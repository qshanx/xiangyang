# source-first 正式模块 CI 原始证据（ca618f56）

本文件将 2026-10-07 22:41 最终模块 CI 的原始日志与 20 张原始截图固定到 Git 可审查文件中。未重新运行 CI、浏览器或模型，也未将后续修复当作本轮验证对象。

## 版本与运行边界

- 被验证 HEAD：`ca618f5694c2e4ccaa21d3178d13bc34d3f424a2`。
- 被验证 Git tree：`068cbb1168282fba772a9cea08c2d632e01465e2`。
- CI run：`.runtime/local-ci/20261007-224138-92217`；运行开始时间以 run ID 为准，为 `2026-10-07T22:41:38+08:00`；完成记录 `summary.txt` mtime 为 `2026-10-07T22:50:48.115245+08:00`。
- `.runtime/local-ci/success` 原值为 `ca618f5694c2e4ccaa21d3178d13bc34d3f424a2 v22.22.3`；`.runtime/local-ci/coverage.json` 同时绑定上述 sha/tree，Node `v22.22.3`，scope `partial`，components `backend-student-learning`、`config`、`frontend-student-learning`，base `24b0b9458b69c4e8f5ce85f30844a5e284c18c88`。
- 这是按模块选择的正式 CI；`summary.txt` 全部 PASS。浏览器汇总为 **260 tests / 260 passed / 0 failed / 0 skipped**。后端学生学习为 **709 tests / 693 passed / 0 failed / 16 skipped**；前端学生学习为 **276 tests / 276 passed / 0 failed / 0 skipped**。保留日志中的全部 skip、警告及子套件输出；不能把某个串联日志末尾的子套件计数当作整个文件的总数。
- 真实模型计时与真实后端业务路径另见 [正式源码模型验收](source-first-production-20261007.md)，其执行 commit 与分母以该文件为准；本文件的受控浏览器用例不能代替那些真实模型验证。

## 隐私检查与原样性

对 10 份 UTF-8 原始日志检查了凭证字段、Bearer、私钥、数据库连接串、手机号和邮箱等模式，并复核最初宽匹配产生的测试名称/构建文件名命中；未发现实际凭证值或实际学生身份信息。20 张图逐张目视检查，内容来自合成题、合成会话与草稿，没有实际学生身份信息。浏览器夹具使用合成认证值及受控 API；不能宣称验证了生产账号。

本证据包没有内容脱敏。8 份日志使用原始字节代码块；`backend-student-learning.log` 与 `frontend-student-learning.log` 的原文自带共 10 处行尾空格，因此使用**可逆 JSON 行数组编码**保存全文，每项为一行且包含原始换行符。此为编码派生、不是内容删改；把数组元素依次拼接再 UTF-8 编码，即逐字节恢复原日志（包括空格、换行与控制字符）。未截断、修剪、合并日志行或移除警告。图片以原始 PNG 字节复制，无缩放、重绘、裁切或压缩。下表 SHA-256 均针对原始文件全部字节。

归档后反提取原始代码块或解码 JSON 行数组，10/10 与源文件及原始 SHA-256 一致；20/20 PNG 复制前后 SHA-256 一致。以下核验代码可从仓库快照独立恢复正文并与元数据表中的原始哈希比对（只输出结果，不写文件）：

```python
from pathlib import Path
import hashlib, json, re
text = Path('docs/acceptance/photo-study-latency/source-first-production-ci-evidence.md').read_bytes().decode('utf-8')
pattern = r'<!-- BEGIN (RAW|JSON LINES) (.*?) -->\n````(?:text|json)\n(.*?)````\n<!-- END \1 \2 -->'
for mode, path, body in re.findall(pattern, text, re.S):
    raw = (''.join(json.loads(body)) if mode == 'JSON LINES' else body).encode('utf-8')
    expected = re.search(r'\| `' + re.escape(path) + r'` \| (\d+) \| `[^`]+` \| `([0-9a-f]{64})`', text)
    assert expected and len(raw) == int(expected[1])
    assert hashlib.sha256(raw).hexdigest() == expected[2]
    print(path, len(raw), expected[2], 'PASS')
```


## 语音证据的层次

### 固定 ASR / 真实浏览器录音及 HTTP

本轮 `artifacts/core-learning/browser.log` 原文包含拍题四步连续空格录音、显式按钮录音、短按不录音、取消/切阶段/离页不上传、转写失焦、超限保留全文、失败后重试、双主题手机/电脑/横屏等用例，全部通过且 browser 总 skip 为 0。

[photo-inline-study.browser.integration.spec.mjs](../../../frontend/test/photo-inline-study.browser.integration.spec.mjs) 在两主题 × 320/390/430/1024/1440 全矩阵截取下列 locating/session 原图；390 garden 路径还验证真实 MediaRecorder、非零音频经本地 multipart 接收、旧录音取消、正确 session 上下文、转写只追加草稿、点击发送才产生一次 action。[wrong-question-coach-entry.browser.integration.spec.mjs](../../../frontend/test/wrong-question-coach-entry.browser.integration.spec.mjs) 的拍题语音测试同样在本轮原始 browser 日志中。

这些路径的语音结果由固定 ASR 接收夹具返回，证明录音、上传、草稿与手动发送交互，不证明真实 ASR 服务的识别质量。下列 390 garden session 图中的“音频已接收”是固定夹具文本。

### 真实 ASR

本轮上述 CI 与 20 张图**没有调用真实 ASR 服务**，不在这里标为通过。真实模型数学/教学验收也不能替代真实 ASR；如果发布门槛要求真实 ASR，须使用单独的真实 ASR 运行证据及其版本、音频、结果和失败分母。

## 双主题五宽：20 张原始图

源目录均为 `.runtime/photo-layout-final/`。每张源 mtime 均严格晚于 `2026-10-07T22:41:38+08:00` 且早于本轮 browser 汇总完成时间；复制时保留了源 mtime。这里只归档 `photo-locating` 与 `photo-session` 的两主题五宽，未加入旧图或其他截图。

| 原图链接 | PNG 尺寸 | 字节数 | 源 mtime（Asia/Shanghai） | 原始 SHA-256 | 本轮时间检查 |
|---|---|---:|---|---|---|
| [photo-locating-320-garden.png](source-first-final-ci-photo-locating-320-garden.png) | 320×844 | 134912 | `2026-10-07T22:46:46.209691+08:00` | `f366a54f6920a1141cf6b5e8e1a0fbf1702f621cee4b00b050a18784aea58ad1` | PASS |
| [photo-session-320-garden.png](source-first-final-ci-photo-session-320-garden.png) | 320×844 | 69096 | `2026-10-07T22:46:47.521591+08:00` | `9f4b97adf4855245c81ea16fe5ba1982e2a48e0d14888961e9d6e80d636698c6` | PASS |
| [photo-locating-390-garden.png](source-first-final-ci-photo-locating-390-garden.png) | 390×844 | 211000 | `2026-10-07T22:46:48.349728+08:00` | `be01231ae95f52f52f947b21e002ec24957b8a9a580be4c126a75c7dca1e26aa` | PASS |
| [photo-session-390-garden.png](source-first-final-ci-photo-session-390-garden.png) | 390×844 | 68826 | `2026-10-07T22:46:50.953420+08:00` | `168311d589cb40cf0f60772fdec66c279648128ac247b8cb76e788e14d460f0d` | PASS |
| [photo-locating-430-garden.png](source-first-final-ci-photo-locating-430-garden.png) | 430×844 | 231452 | `2026-10-07T22:46:51.891052+08:00` | `c0c6ebdbdde72948c2b1138b30ad9b43face33a092369c766d3814616267c997` | PASS |
| [photo-session-430-garden.png](source-first-final-ci-photo-session-430-garden.png) | 430×844 | 99629 | `2026-10-07T22:46:53.081521+08:00` | `46c4c0be1a2c885758b6aa34755104a4972fefb625dc82cb962b5bc47a832560` | PASS |
| [photo-locating-1024-garden.png](source-first-final-ci-photo-locating-1024-garden.png) | 1024×900 | 309333 | `2026-10-07T22:46:54.024827+08:00` | `0f642dd706ff11aa2b2c0384640555a1a49ecdb0d385cd5d064a69ca96b91d1b` | PASS |
| [photo-session-1024-garden.png](source-first-final-ci-photo-session-1024-garden.png) | 1024×900 | 206061 | `2026-10-07T22:46:54.808975+08:00` | `e0b4da13316a5de78e831a428385465b1afab853e4c243a9494bc4cc377a0c4a` | PASS |
| [photo-locating-1440-garden.png](source-first-final-ci-photo-locating-1440-garden.png) | 1440×900 | 318077 | `2026-10-07T22:46:55.702123+08:00` | `f0e791715c959112fec99b7944f5b47d7797ee92f6da2d08806903d7b84b6185` | PASS |
| [photo-session-1440-garden.png](source-first-final-ci-photo-session-1440-garden.png) | 1440×900 | 212368 | `2026-10-07T22:46:56.485795+08:00` | `29e55ff6ce422a448b66d82713288402eedf1a338ee69d652582930742879d9a` | PASS |
| [photo-locating-320-smart-blue.png](source-first-final-ci-photo-locating-320-smart-blue.png) | 320×844 | 135051 | `2026-10-07T22:46:57.291094+08:00` | `75244e31f6442a17d5e3d7d38a4990e3b8182b7d951abcf17afd9f2f18124e3f` | PASS |
| [photo-session-320-smart-blue.png](source-first-final-ci-photo-session-320-smart-blue.png) | 320×844 | 69311 | `2026-10-07T22:46:58.598469+08:00` | `d13565129c4c80b0f967ea24fab7bc2293902d7f3967f99b7cfddf11b767c92f` | PASS |
| [photo-locating-390-smart-blue.png](source-first-final-ci-photo-locating-390-smart-blue.png) | 390×844 | 211200 | `2026-10-07T22:46:59.515609+08:00` | `e95525eb2ef814ca5fba5aa54eede3e3d72d79728ad49d088fd7a3834ed6b794` | PASS |
| [photo-session-390-smart-blue.png](source-first-final-ci-photo-session-390-smart-blue.png) | 390×844 | 76188 | `2026-10-07T22:47:00.681471+08:00` | `eb26401049ab997f40df37168ad72b9f6efaedde8204698900c082b3f3c667cf` | PASS |
| [photo-locating-430-smart-blue.png](source-first-final-ci-photo-locating-430-smart-blue.png) | 430×844 | 231618 | `2026-10-07T22:47:01.635802+08:00` | `eb7e4862de4b73cdaaac1fe64383039acb88ab484ce819f6503b84c3e64a9388` | PASS |
| [photo-session-430-smart-blue.png](source-first-final-ci-photo-session-430-smart-blue.png) | 430×844 | 100130 | `2026-10-07T22:47:02.833551+08:00` | `d9fbaa4788a866076724520ed0c0fe1a561ef2085a6e783037289612bbfe30aa` | PASS |
| [photo-locating-1024-smart-blue.png](source-first-final-ci-photo-locating-1024-smart-blue.png) | 1024×900 | 309418 | `2026-10-07T22:47:03.711171+08:00` | `9eb97acdb628a2a04643b21423139be605da64758bcb67f5861d4d40f1541e42` | PASS |
| [photo-session-1024-smart-blue.png](source-first-final-ci-photo-session-1024-smart-blue.png) | 1024×900 | 206645 | `2026-10-07T22:47:04.510797+08:00` | `f45dbc6af9dcea86072e3817af130df0ca1ef4bee132ac194d032529d46239f5` | PASS |
| [photo-locating-1440-smart-blue.png](source-first-final-ci-photo-locating-1440-smart-blue.png) | 1440×900 | 318181 | `2026-10-07T22:47:05.287620+08:00` | `e50dc70d8deb5af6152b4d2af03d7985e40616c8b6b42d659eae094f30ca8eb9` | PASS |
| [photo-session-1440-smart-blue.png](source-first-final-ci-photo-session-1440-smart-blue.png) | 1440×900 | 212989 | `2026-10-07T22:47:06.088299+08:00` | `389079099124a2fb5fb24bce9d0ebcc65495dd6c92da585a3f57769d7dd4ddac` | PASS |

## 10 份日志原始元数据

以下日志以完整原文代码块或可逆 JSON 行数组保存在本文，读审查快照即可取得正文，不依赖本地 `.runtime`。`BEGIN RAW` / `END RAW` 与 `BEGIN JSON LINES` / `END JSON LINES` 标记仅属于封装，不属于源文件。

| 原始路径 | 字节数 | 原始 mtime（Asia/Shanghai） | 原始 SHA-256 |
|---|---:|---|---|
| `.runtime/local-ci/20261007-224138-92217/plan.json` | 2107 | `2026-10-07T22:41:38.945830+08:00` | `3947b68791ac15d01450ba1cc3d8cbbab340df13fea690bdeee3034d71718f64` |
| `.runtime/local-ci/20261007-224138-92217/summary.txt` | 297 | `2026-10-07T22:50:48.115245+08:00` | `80d0d27b67f61922732873a6f677fb43a5f0ead69daebe25263ad17e728a8ef6` |
| `.runtime/local-ci/20261007-224138-92217/photo-study-migration.log` | 19754 | `2026-10-07T22:42:15.916359+08:00` | `3ed9d3abdfae6663c7d20e2b54fa1faa7a96b1a8de3e8e1f902d3ca03a1d0ed8` |
| `.runtime/local-ci/20261007-224138-92217/backend-student-learning.log` | 352559 | `2026-10-07T22:44:21.484571+08:00` | `25c0c0a15290e35fb4c8aade76a3487dce64758808d559ff6240c01d30e442a5` |
| `.runtime/local-ci/20261007-224138-92217/configuration.log` | 58761 | `2026-10-07T22:45:18.521072+08:00` | `884ce765ea958955f43ffce13854abfb1fdb6bfcd0d0db085973349f4aa0ac1b` |
| `.runtime/local-ci/20261007-224138-92217/frontend-student-learning.log` | 58732 | `2026-10-07T22:45:19.863304+08:00` | `bfbbfb39d869ed5805b5c5827feff93fe3a782e2a9ae83f5d33082c4e8274feb` |
| `.runtime/local-ci/20261007-224138-92217/backend-build.log` | 71 | `2026-10-07T22:44:22.048198+08:00` | `bd27f98fa73101e1b25755d1a78c320d20f90669327c735a954b51dd004b398f` |
| `.runtime/local-ci/20261007-224138-92217/frontend-build.log` | 27092 | `2026-10-07T22:45:30.687294+08:00` | `f6c59ca37fee7041d28c34e5addb2c203c069b7dcd3caaac586881aa76c05a96` |
| `artifacts/core-learning/browser.json` | 171 | `2026-10-07T22:50:48.104163+08:00` | `57c6a8ec5129a3642b415fe2043d403cb47c0476568f807cb92881d9d1219b75` |
| `artifacts/core-learning/browser.log` | 57117 | `2026-10-07T22:50:48.104070+08:00` | `3fbc028336a0a3a1c1e23d17f1343870a6d17e3a76e8e67cacb730c524b36abe` |

## 原始日志全文

<details>
<summary>.runtime/local-ci/20261007-224138-92217/plan.json（2107 bytes）</summary>

<!-- BEGIN RAW .runtime/local-ci/20261007-224138-92217/plan.json -->
````json
{"scope":"partial","components":["backend-student-learning","config","frontend-student-learning"],"base":"24b0b9458b69c4e8f5ce85f30844a5e284c18c88","source":"local","files":["ARCHITECTURE.md","CLAUDE_MAP.md","PROJECT_LOG.md","PROJECT_STATUS.md","backend/scripts/test-photo-study-postgres.sh","backend/src/student/photo-study/photo-collection.service.ts","backend/src/student/photo-study/photo-recognition.service.ts","backend/src/student/photo-study/photo-reference.service.ts","backend/src/student/photo-study/photo-study.service.ts","backend/src/student/photo-study/photo-study.types.ts","backend/src/student/student-wrong-question-ai-analysis.service.ts","backend/src/student/student.module.ts","backend/src/student/wrong-question-coach-instructions.ts","backend/test/photo-intake-reference.spec.ts","backend/test/photo-recognition.spec.ts","backend/test/photo-reference.spec.ts","backend/test/photo-source-first-contract.spec.ts","backend/test/photo-source-first.postgres.integration.spec.ts","backend/test/photo-source-reference-ai.spec.ts","backend/test/photo-study-batch.postgres.integration.spec.ts","backend/test/photo-study-revision.postgres.integration.spec.ts","docs/acceptance/photo-study-latency/source-first-production-20261007-collection-390.png","docs/acceptance/photo-study-latency/source-first-production-20261007-study-1440.png","docs/acceptance/photo-study-latency/source-first-production-20261007.md","docs/perf/BRIEF.md","docs/perf/实验日志.md","docs/product/function-map.md","docs/product/product-function-map.json","docs/specs/2026-10-07-photo-single-pass-intake.md","docs/specs/2026-10-07-photo-source-first-production.md","frontend/src/components/photo-study/PhotoBatchReview.vue","frontend/src/modules/photo-study.ts","frontend/src/views/admin/Tokens.vue","frontend/src/views/student/PhotoStudy.vue","frontend/test/photo-inline-study.browser.integration.spec.mjs","frontend/test/photo-source-first.browser.integration.spec.mjs","frontend/test/photo-study-state.spec.mjs","scripts/core-learning-suites.json","scripts/local-ci-plan.mjs","scripts/test/local-ci-plan.spec.mjs"]}
````
<!-- END RAW .runtime/local-ci/20261007-224138-92217/plan.json -->

</details>

<details>
<summary>.runtime/local-ci/20261007-224138-92217/summary.txt（297 bytes）</summary>

<!-- BEGIN RAW .runtime/local-ci/20261007-224138-92217/summary.txt -->
````text
PASS repository-safety
PASS install-backend
PASS install-frontend
PASS prisma
PASS photo-study-migration
PASS backend-student-learning
PASS backend-build
PASS install-backend
PASS configuration
PASS install-frontend
PASS frontend-student-learning
PASS frontend-build
PASS student-learning-browser
````
<!-- END RAW .runtime/local-ci/20261007-224138-92217/summary.txt -->

</details>

<details>
<summary>.runtime/local-ci/20261007-224138-92217/photo-study-migration.log（19754 bytes）</summary>

<!-- BEGIN RAW .runtime/local-ci/20261007-224138-92217/photo-study-migration.log -->
````text
psql:prisma/migrations/20261002220000_lesson_animation_progress/migration.sql:22: NOTICE:  identifier "lesson_animation_progress_learner_id_lesson_id_catalog_version_key" will be truncated to "lesson_animation_progress_learner_id_lesson_id_catalog_version_"
TAP version 13
# Subtest: private persisted photo batches, idempotency and revision
ok 1 - private persisted photo batches, idempotency and revision
  ---
  duration_ms: 1354.394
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
# duration_ms 4506.026
TAP version 13
# Subtest: recognized crop handoff saves the corrected question for the existing four-step learning screen
ok 1 - recognized crop handoff saves the corrected question for the existing four-step learning screen
  ---
  duration_ms: 65.886333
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
# duration_ms 2345.405959
TAP version 13
# Subtest: photo four-step private state, concurrent start/edit, attachments and linked legacy refresh
ok 1 - photo four-step private state, concurrent start/edit, attachments and linked legacy refresh
  ---
  duration_ms: 169.434709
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
# duration_ms 2754.525708
TAP version 13
# Subtest: explicit collection preserves one teaching session, assigns notebook atomically and replays without duplicates
ok 1 - explicit collection preserves one teaching session, assigns notebook atomically and replays without duplicates
  ---
  duration_ms: 87.115458
  type: 'test'
  ...
# Subtest: partial failure, edited titles, target races, authorization and collection before teaching
    # Subtest: item 2 failure preserves item 1 and same-request retry only retries the failure
    ok 1 - item 2 failure preserves item 1 and same-request retry only retries the failure
      ---
      duration_ms: 42.349542
      type: 'test'
      ...
    # Subtest: manual collection stays open for a second crop and completes only after pending work is cleared
    ok 2 - manual collection stays open for a second crop and completes only after pending work is cleared
      ---
      duration_ms: 44.485708
      type: 'test'
      ...
    # Subtest: foreign candidates and missing targets fail before model or content work
    ok 3 - foreign candidates and missing targets fail before model or content work
      ---
      duration_ms: 13.297
      type: 'test'
      ...
    # Subtest: an edited invalid title cannot persist an old answer
    ok 4 - an edited invalid title cannot persist an old answer
      ---
      duration_ms: 12.22675
      type: 'test'
      ...
    # Subtest: solve then teacher seeds and reads the same reviewed private answer
    ok 5 - solve then teacher seeds and reads the same reviewed private answer
      ---
      duration_ms: 15.847875
      type: 'test'
      ...
    # Subtest: concurrent solves at one revision share the first persisted review and fence teaching once
    ok 6 - concurrent solves at one revision share the first persisted review and fence teaching once
      ---
      duration_ms: 19.713416
      type: 'test'
      ...
    # Subtest: solve changes private context without resetting history and fences an in-flight coaching reply
    ok 7 - solve changes private context without resetting history and fences an in-flight coaching reply
      ---
      duration_ms: 15.459584
      type: 'test'
      ...
    # Subtest: collect changes private context without resetting history and fences an in-flight coaching reply
    ok 8 - collect changes private context without resetting history and fences an in-flight coaching reply
      ---
      duration_ms: 18.134291
      type: 'test'
      ...
    # Subtest: private answer changes roll back an in-flight coaching image together with its reply
    ok 9 - private answer changes roll back an in-flight coaching image together with its reply
      ---
      duration_ms: 14.088125
      type: 'test'
      ...
    # Subtest: target changes during model review roll back content and placement, then requires a fresh confirmation
    ok 10 - target changes during model review roll back content and placement, then requires a fresh confirmation
      ---
      duration_ms: 44.901083
      type: 'test'
      ...
    # Subtest: collection rejects the reviewed target and candidate versions after another device changes them
    ok 11 - collection rejects the reviewed target and candidate versions after another device changes them
      ---
      duration_ms: 23.665833
      type: 'test'
      ...
    # Subtest: a confirmed request cannot replay a different request that collected the candidate first
    ok 12 - a confirmed request cannot replay a different request that collected the candidate first
      ---
      duration_ms: 181.988292
      type: 'test'
      ...
    # Subtest: every selected card revision is validated before accepting a mixed snapshot manifest
    ok 13 - every selected card revision is validated before accepting a mixed snapshot manifest
      ---
      duration_ms: 160.881
      type: 'test'
      ...
    # Subtest: collection without teaching retains the image and cannot create a competing photo session later
    ok 14 - collection without teaching retains the image and cannot create a competing photo session later
      ---
      duration_ms: 201.453208
      type: 'test'
      ...
    # Subtest: unprocessed pages prevent completion after all selected candidates are collected
    ok 15 - unprocessed pages prevent completion after all selected candidates are collected
      ---
      duration_ms: 27.126042
      type: 'test'
      ...
    # Subtest: owner failure rolls back both content and correction rows and remains retryable
    ok 16 - owner failure rolls back both content and correction rows and remains retryable
      ---
      duration_ms: 21.485834
      type: 'test'
      ...
    # Subtest: an edit while solve is in flight cannot persist or return the superseded answer
    ok 17 - an edit while solve is in flight cannot persist or return the superseded answer
      ---
      duration_ms: 76.343166
      type: 'test'
      ...
    # Subtest: authenticated HTTP solve and collect keep private headers, ownership and both teaching entry rules
    ok 18 - authenticated HTTP solve and collect keep private headers, ownership and both teaching entry rules
      ---
      duration_ms: 136.030667
      type: 'test'
      ...
    1..18
ok 2 - partial failure, edited titles, target races, authorization and collection before teaching
  ---
  duration_ms: 1097.10725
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
# duration_ms 3746.607292
TAP version 13
# Subtest: manual crop: actual HTTP, image cropping and isolated PostgreSQL with deterministic AI substitute
ok 1 - manual crop: actual HTTP, image cropping and isolated PostgreSQL with deterministic AI substitute
  ---
  duration_ms: 439.36325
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
# duration_ms 3151.417041
TAP version 13
# Subtest: public enrollment revision replaces two effective mistakes with one while retaining history and fencing old entries
ok 1 - public enrollment revision replaces two effective mistakes with one while retaining history and fencing old entries
  ---
  duration_ms: 597.991208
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
# duration_ms 3178.352208
TAP version 13
# [Nest] 24966  - 10/07/2026, 10:42:14 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 24966  - 10/07/2026, 10:42:14 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"d16ec1a9-d16d-47e2-a799-2bd924f04551","attempt":1,"modelId":1,"elapsedMs":2,"outcome":"success"}
# [Nest] 24966  - 10/07/2026, 10:42:14 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"3851f87b-76e9-4c74-a5ce-a71de0439951","attempt":1,"modelId":1,"elapsedMs":12,"outcome":"success"}
# Subtest: durable source-first services preserve PostgreSQL state, ownership and concurrent commands
    # Subtest: crop source commits before reference; early verification and repeated teaching reuse the same result through solve and collection
    ok 1 - crop source commits before reference; early verification and repeated teaching reuse the same result through solve and collection
      ---
      duration_ms: 219.726083
      type: 'test'
      ...
# [Nest] 24966  - 10/07/2026, 10:42:14 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 24966  - 10/07/2026, 10:42:14 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"77d0c967-6fe4-4724-8812-cbdce8d89075","attempt":1,"modelId":2,"elapsedMs":1,"outcome":"success"}
# [Nest] 24966  - 10/07/2026, 10:42:14 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"2d181258-f1d0-43b1-ab0a-74c05029b844","attempt":1,"modelId":2,"elapsedMs":5,"outcome":"success"}
# [Nest] 24966  - 10/07/2026, 10:42:14 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"8a13937d-2de5-40b0-8ae0-d4b983a015c4","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 24966  - 10/07/2026, 10:42:14 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"ffb94e56-13cf-416b-9396-bdd213e6f422","attempt":1,"modelId":2,"elapsedMs":5,"outcome":"success"}
    # Subtest: full-page source supports pending solve and pending collection without duplicate provider calls
    ok 2 - full-page source supports pending solve and pending collection without duplicate provider calls
      ---
      duration_ms: 172.118833
      type: 'test'
      ...
# [Nest] 24966  - 10/07/2026, 10:42:14 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 24966  - 10/07/2026, 10:42:14 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"b61b996f-2e80-4de7-8a73-409c73bec746","attempt":1,"modelId":3,"elapsedMs":0,"outcome":"success"}
# [Nest] 24966  - 10/07/2026, 10:42:14 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"820e931e-4599-4b8a-b799-372ada9f5218","attempt":1,"modelId":3,"elapsedMs":18,"outcome":"success"}
    # Subtest: subject and student-answer edits keep the task and diagram but invalidate earlier verification and teaching revisions
    ok 3 - subject and student-answer edits keep the task and diagram but invalidate earlier verification and teaching revisions
      ---
      duration_ms: 144.319166
      type: 'test'
      ...
# [Nest] 24966  - 10/07/2026, 10:42:14 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 24966  - 10/07/2026, 10:42:14 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"65ccf7f9-f6a7-45eb-8e85-57be21b13ef2","attempt":1,"modelId":4,"elapsedMs":1,"outcome":"success"}
# [Nest] 24966  - 10/07/2026, 10:42:14 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"caee1edc-b125-4799-b984-f781b4ae9bc2","attempt":1,"modelId":4,"elapsedMs":13,"outcome":"success"}
# [Nest] 24966  - 10/07/2026, 10:42:14 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"b36e09ee-c9e5-44e7-9ab1-1f16ec732446","attempt":1,"modelId":4,"elapsedMs":0,"outcome":"success"}
# [Nest] 24966  - 10/07/2026, 10:42:14 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"4c31ad94-e8c6-4f9c-a782-3ae3a9da28c0","attempt":1,"modelId":4,"elapsedMs":11,"outcome":"success"}
# [Nest] 24966  - 10/07/2026, 10:42:14 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"5d5c4d90-e4c5-4ac8-bbd1-8d3c25ff1518","attempt":1,"modelId":4,"elapsedMs":0,"outcome":"success"}
# [Nest] 24966  - 10/07/2026, 10:42:14 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"c199c820-b2d7-4d51-b0f9-a3c1b89f8f04","attempt":1,"modelId":4,"elapsedMs":11,"outcome":"success"}
# [Nest] 24966  - 10/07/2026, 10:42:14 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"00a9f4a7-73b1-4321-9b83-eaaf69f595db","attempt":1,"modelId":4,"elapsedMs":0,"outcome":"success"}
# [Nest] 24966  - 10/07/2026, 10:42:14 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"6c14744c-c979-46ee-b8fa-66fb628a5ba8","attempt":1,"modelId":4,"elapsedMs":11,"outcome":"success"}
    # Subtest: source edits, region changes, splitting and abandonment reject late reference commits
    ok 4 - source edits, region changes, splitting and abandonment reject late reference commits
      ---
      duration_ms: 267.874541
      type: 'test'
      ...
# [Nest] 24966  - 10/07/2026, 10:42:14 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 24966  - 10/07/2026, 10:42:15 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"4103c36a-4a2e-479e-ad62-79f917a1acec","attempt":1,"modelId":5,"elapsedMs":0,"outcome":"success"}
# [Nest] 24966  - 10/07/2026, 10:42:15 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"6424b625-403e-46a2-ab8c-8cd9ca7917d8","attempt":1,"modelId":5,"elapsedMs":3,"outcome":"success"}
# [Nest] 24966  - 10/07/2026, 10:42:15 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"c50eaa2e-a364-48ee-b1e9-c61d840bbd86","attempt":1,"modelId":5,"elapsedMs":0,"outcome":"success"}
# [Nest] 24966  - 10/07/2026, 10:42:15 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"af6f3008-7950-449f-ac20-6b49e7df43a6","attempt":1,"modelId":5,"elapsedMs":6,"outcome":"success"}
# [Nest] 24966  - 10/07/2026, 10:42:15 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"ae05f1b1-893f-4c34-9f66-7b469bf0b0ea","attempt":1,"modelId":5,"elapsedMs":0,"outcome":"success"}
# [Nest] 24966  - 10/07/2026, 10:42:15 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"11eee774-4ef3-4497-a504-750e350df678","attempt":1,"modelId":5,"elapsedMs":4,"outcome":"success"}
    # Subtest: candidate and batch lock ordering lets abandonment cancel teaching or solve and lets teaching fence a competing edit
    ok 5 - candidate and batch lock ordering lets abandonment cancel teaching or solve and lets teaching fence a competing edit
      ---
      duration_ms: 387.810209
      type: 'test'
      ...
# [Nest] 24966  - 10/07/2026, 10:42:15 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 24966  - 10/07/2026, 10:42:15 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"1baba776-8798-4640-8b87-4e9a700472f9","attempt":1,"modelId":6,"elapsedMs":17,"outcome":"success"}
# [Nest] 24966  - 10/07/2026, 10:42:15 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"f9007f02-0f30-4221-8b60-014827e7651b","attempt":1,"modelId":6,"elapsedMs":21,"outcome":"success"}
    # Subtest: source committed after worker shutdown is recovered by one of two PostgreSQL lease contenders
    ok 6 - source committed after worker shutdown is recovered by one of two PostgreSQL lease contenders
      ---
      duration_ms: 182.713542
      type: 'test'
      ...
# [Nest] 24966  - 10/07/2026, 10:42:15 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 24966  - 10/07/2026, 10:42:15 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"95102c85-9bb4-48da-96fd-55c1807022da","attempt":1,"modelId":7,"elapsedMs":16,"outcome":"success"}
    # Subtest: expired operation recovery cannot gain another 45 seconds or release a later budget token
    ok 7 - expired operation recovery cannot gain another 45 seconds or release a later budget token
      ---
      duration_ms: 103.999333
      type: 'test'
      ...
# [Nest] 24966  - 10/07/2026, 10:42:15 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 24966  - 10/07/2026, 10:42:15 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"de980d88-ab4c-4514-9bd9-7efd2000819f","attempt":1,"modelId":8,"elapsedMs":17,"outcome":"success"}
    # Subtest: foreign and stale commands reject before waking a durable task
    ok 8 - foreign and stale commands reject before waking a durable task
      ---
      duration_ms: 81.295958
      type: 'test'
      ...
# [Nest] 24966  - 10/07/2026, 10:42:15 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 24966  - 10/07/2026, 10:42:15 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"1bcfa8fd-a340-4a91-9691-7d89d16e1aed","attempt":1,"modelId":9,"elapsedMs":0,"outcome":"success"}
# [Nest] 24966  - 10/07/2026, 10:42:15 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"1b1c319b-6f63-49e3-b575-86d3f69b7f34","attempt":1,"modelId":9,"elapsedMs":3,"outcome":"invalid_response"}
# [Nest] 24966  - 10/07/2026, 10:42:15 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"7fe75474-e5b0-4794-89ab-57ea8eb954a1","attempt":1,"modelId":9,"elapsedMs":0,"outcome":"success"}
# [Nest] 24966  - 10/07/2026, 10:42:15 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"aba07cdc-ae5a-4743-87d7-e768d430a0a0","attempt":1,"modelId":9,"elapsedMs":4,"outcome":"invalid_response"}
    # Subtest: strict reference failures preserve complete source and block teaching and enrollment without fallback
    ok 9 - strict reference failures preserve complete source and block teaching and enrollment without fallback
      ---
      duration_ms: 141.764958
      type: 'test'
      ...
    1..9
ok 1 - durable source-first services preserve PostgreSQL state, ownership and concurrent commands
  ---
  duration_ms: 1703.484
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
# duration_ms 4101.756708
````
<!-- END RAW .runtime/local-ci/20261007-224138-92217/photo-study-migration.log -->

</details>

<details>
<summary>.runtime/local-ci/20261007-224138-92217/backend-student-learning.log（352559 bytes）</summary>

<!-- BEGIN JSON LINES .runtime/local-ci/20261007-224138-92217/backend-student-learning.log -->
````json
[
  "npm notice run xiangyang-backend@1.0.0 test:ci\n",
  "npm notice run node scripts/run-ci-tests.js\n",
  "CI 代码回归: 90 个文件；教材数据验收: 10 个文件转交发布后门禁\n",
  "TAP version 13\n",
  "# Subtest: role controller accepts only the role bound to the current token\n",
  "ok 1 - role controller accepts only the role bound to the current token\n",
  "  ---\n",
  "  duration_ms: 0.562375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: role controller fails closed when activeRole is missing even if roles contains the target role\n",
  "ok 2 - role controller fails closed when activeRole is missing even if roles contains the target role\n",
  "  ---\n",
  "  duration_ms: 0.059959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: public routes are not forced through active-role authorization\n",
  "ok 3 - public routes are not forced through active-role authorization\n",
  "  ---\n",
  "  duration_ms: 0.036375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: every student and parent HTTP controller declares its required active role\n",
  "ok 4 - every student and parent HTTP controller declares its required active role\n",
  "  ---\n",
  "  duration_ms: 3.624042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: client report accepts visible frame after response completion and drops arbitrary content\n",
  "ok 5 - client report accepts visible frame after response completion and drops arbitrary content\n",
  "  ---\n",
  "  duration_ms: 0.985042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: only owned sessions can report and metric persistence does not hold the response\n",
  "ok 6 - only owned sessions can report and metric persistence does not hold the response\n",
  "  ---\n",
  "  duration_ms: 0.376166\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: retention deletes only old journey timing rows\n",
  "ok 7 - retention deletes only old journey timing rows\n",
  "  ---\n",
  "  duration_ms: 0.085\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 25186  - 10/07/2026, 10:42:21 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 25186  - 10/07/2026, 10:42:21 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 25186  - 10/07/2026, 10:42:21 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 25186  - 10/07/2026, 10:42:21 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25186  - 10/07/2026, 10:42:21 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=layout\n",
  "# [Nest] 25186  - 10/07/2026, 10:42:21 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=layout latencyMs=0 responseLength=5\n",
  "# Subtest: 错题教练 guide 模型请求包含排版规范但不改变答案披露规则\n",
  "ok 8 - 错题教练 guide 模型请求包含排版规范但不改变答案披露规则\n",
  "  ---\n",
  "  duration_ms: 1.461458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 错题教练 explain 模型请求包含排版规范但不改变答案披露规则\n",
  "ok 9 - 错题教练 explain 模型请求包含排版规范但不改变答案披露规则\n",
  "  ---\n",
  "  duration_ms: 0.196959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 错题教练 practice 模型请求包含排版规范但不改变答案披露规则\n",
  "ok 10 - 错题教练 practice 模型请求包含排版规范但不改变答案披露规则\n",
  "  ---\n",
  "  duration_ms: 0.181208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 未选教材但启用富内容的普通教练也收到排版规范\n",
  "ok 11 - 未选教材但启用富内容的普通教练也收到排版规范\n",
  "  ---\n",
  "  duration_ms: 0.465541\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 停用的发布验收不能发起注册或其他网络请求\n",
  "ok 12 - 停用的发布验收不能发起注册或其他网络请求\n",
  "  ---\n",
  "  duration_ms: 0.461041\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 25232  - 10/07/2026, 10:42:23 PM     LOG [AuthService] ✅ 登录成功: shared-user\n",
  "# [Nest] 25232  - 10/07/2026, 10:42:23 PM     LOG [AuthService] ✅ 登录成功: shared-user\n",
  "# [Nest] 25232  - 10/07/2026, 10:42:23 PM     LOG [AuthService] ✅ 登录成功: shared-user\n",
  "# [Nest] 25232  - 10/07/2026, 10:42:23 PM     LOG [AuthService] ✅ 注册成功: new-student (student)\n",
  "# Subtest: multi-role login binds both credentials to the server-confirmed requested role\n",
  "ok 13 - multi-role login binds both credentials to the server-confirmed requested role\n",
  "  ---\n",
  "  duration_ms: 5.013542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: multi-role login fails closed when the requested role is absent or not owned\n",
  "ok 14 - multi-role login fails closed when the requested role is absent or not owned\n",
  "  ---\n",
  "  duration_ms: 3.718709\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: switching active role revalidates membership and replaces both credentials\n",
  "ok 15 - switching active role revalidates membership and replaces both credentials\n",
  "  ---\n",
  "  duration_ms: 0.488666\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a local three-role demo identity can log in and switch across student, parent, and teacher\n",
  "ok 16 - a local three-role demo identity can log in and switch across student, parent, and teacher\n",
  "  ---\n",
  "  duration_ms: 2.783792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: refresh rejects credentials whose bound role is no longer assigned\n",
  "ok 17 - refresh rejects credentials whose bound role is no longer assigned\n",
  "  ---\n",
  "  duration_ms: 0.444834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: refresh accepts only role-bound refresh credentials\n",
  "ok 18 - refresh accepts only role-bound refresh credentials\n",
  "  ---\n",
  "  duration_ms: 0.16175\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: JWT validation accepts only role-bound access credentials\n",
  "ok 19 - JWT validation accepts only role-bound access credentials\n",
  "  ---\n",
  "  duration_ms: 0.803125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: password tokenVersion change invalidates both role sessions and a new login restores access\n",
  "ok 20 - password tokenVersion change invalidates both role sessions and a new login restores access\n",
  "  ---\n",
  "  duration_ms: 2.558167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: student registration creates one shared account with student and parent roles but no guardian binding\n",
  "ok 21 - student registration creates one shared account with student and parent roles but no guardian binding\n",
  "  ---\n",
  "  duration_ms: 67.646166\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: public registration does not create a new independent parent account\n",
  "ok 22 - public registration does not create a new independent parent account\n",
  "  ---\n",
  "  duration_ms: 0.356708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP Chat Adapter forwards GPT/Kimi-compatible image blocks through the existing chat endpoint\n",
  "ok 23 - HTTP Chat Adapter forwards GPT/Kimi-compatible image blocks through the existing chat endpoint\n",
  "  ---\n",
  "  duration_ms: 1.684542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 25251  - 10/07/2026, 10:42:24 PM     LOG [HttpSpeechSynthesisAdapter] {\"event\":\"speech_gateway_request_finished\",\"requestId\":\"speech-task-1\",\"outcome\":\"success\",\"status\":200,\"durationMs\":0}\n",
  "# [Nest] 25251  - 10/07/2026, 10:42:24 PM     LOG [HttpSpeechSynthesisAdapter] {\"event\":\"speech_gateway_request_finished\",\"requestId\":\"speech-task-2\",\"outcome\":\"upstream_timeout\",\"status\":504,\"durationMs\":0}\n",
  "# [Nest] 25251  - 10/07/2026, 10:42:24 PM     LOG [HttpSpeechSynthesisAdapter] {\"event\":\"speech_gateway_request_finished\",\"requestId\":\"speech-task-2\",\"outcome\":\"upstream_rate_limited\",\"status\":429,\"durationMs\":0}\n",
  "# [Nest] 25251  - 10/07/2026, 10:42:24 PM     LOG [HttpSpeechSynthesisAdapter] {\"event\":\"speech_gateway_request_finished\",\"requestId\":\"speech-task-2\",\"outcome\":\"speech_not_configured\",\"status\":401,\"durationMs\":0}\n",
  "# [Nest] 25251  - 10/07/2026, 10:42:24 PM     LOG [HttpSpeechSynthesisAdapter] {\"event\":\"speech_gateway_request_finished\",\"requestId\":\"speech-task-2\",\"outcome\":\"speech_not_configured\",\"status\":503,\"durationMs\":0}\n",
  "# [Nest] 25251  - 10/07/2026, 10:42:24 PM     LOG [HttpSpeechSynthesisAdapter] {\"event\":\"speech_gateway_request_finished\",\"requestId\":\"speech-task-2\",\"outcome\":\"unsupported_audio_format\",\"status\":502,\"durationMs\":1}\n",
  "# [Nest] 25251  - 10/07/2026, 10:42:24 PM     LOG [HttpSpeechSynthesisAdapter] {\"event\":\"speech_gateway_request_finished\",\"requestId\":\"speech-task-3\",\"outcome\":\"upstream_timeout\",\"durationMs\":0}\n",
  "# [Nest] 25251  - 10/07/2026, 10:42:24 PM     LOG [HttpSpeechSynthesisAdapter] {\"event\":\"speech_gateway_request_finished\",\"requestId\":\"speech-task-audio-validation\",\"outcome\":\"unsupported_audio_format\",\"status\":200,\"durationMs\":0}\n",
  "# [Nest] 25251  - 10/07/2026, 10:42:24 PM     LOG [HttpSpeechSynthesisAdapter] {\"event\":\"speech_gateway_request_finished\",\"requestId\":\"speech-task-audio-validation\",\"outcome\":\"invalid_gateway_response\",\"status\":200,\"durationMs\":0}\n",
  "# [Nest] 25251  - 10/07/2026, 10:42:24 PM     LOG [HttpSpeechSynthesisAdapter] {\"event\":\"speech_gateway_request_finished\",\"requestId\":\"speech-task-audio-validation\",\"outcome\":\"invalid_gateway_response\",\"status\":200,\"durationMs\":0}\n",
  "# Subtest: HTTP Chat Adapter sends only a business alias and generation inputs to AI Gateway\n",
  "ok 24 - HTTP Chat Adapter sends only a business alias and generation inputs to AI Gateway\n",
  "  ---\n",
  "  duration_ms: 1.886792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP Speech Adapter sends only a visible English block and a gateway model alias\n",
  "ok 25 - HTTP Speech Adapter sends only a visible English block and a gateway model alias\n",
  "  ---\n",
  "  duration_ms: 0.892042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP Speech Adapter preserves timeout, rate-limit, and configuration failures\n",
  "ok 26 - HTTP Speech Adapter preserves timeout, rate-limit, and configuration failures\n",
  "  ---\n",
  "  duration_ms: 0.995125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP Speech Adapter classifies its own deadline as a timeout\n",
  "ok 27 - HTTP Speech Adapter classifies its own deadline as a timeout\n",
  "  ---\n",
  "  duration_ms: 0.117625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP Speech Adapter rejects unsupported and corrupted audio before returning success\n",
  "ok 28 - HTTP Speech Adapter rejects unsupported and corrupted audio before returning success\n",
  "  ---\n",
  "  duration_ms: 1.3245\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP Chat Adapter maps Gateway timeout and model errors to stable codes\n",
  "ok 29 - HTTP Chat Adapter maps Gateway timeout and model errors to stable codes\n",
  "  ---\n",
  "  duration_ms: 0.283417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP Chat Adapter streams Gateway deltas using only the business alias\n",
  "ok 30 - HTTP Chat Adapter streams Gateway deltas using only the business alias\n",
  "  ---\n",
  "  duration_ms: 0.322958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP Chat Adapter maps a Gateway stream failure to a stable code\n",
  "ok 31 - HTTP Chat Adapter maps a Gateway stream failure to a stable code\n",
  "  ---\n",
  "  duration_ms: 0.159625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP Chat Adapter fails an idle Gateway stream instead of leaving the tutor pending\n",
  "ok 32 - HTTP Chat Adapter fails an idle Gateway stream instead of leaving the tutor pending\n",
  "  ---\n",
  "  duration_ms: 5.854917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 25251  - 10/07/2026, 10:42:24 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=25 sourceFiles=[\"数学七年级下册.pdf\"]\n",
  "# [Nest] 25251  - 10/07/2026, 10:42:24 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=teacher-primary\n",
  "# [Nest] 25251  - 10/07/2026, 10:42:24 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=teacher-primary latencyMs=0 responseLength=36\n",
  "# [Nest] 25251  - 10/07/2026, 10:42:24 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25251  - 10/07/2026, 10:42:24 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=teacher-primary\n",
  "# [Nest] 25251  - 10/07/2026, 10:42:24 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=teacher-primary latencyMs=0 responseLength=3\n",
  "# [Nest] 25251  - 10/07/2026, 10:42:24 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25251  - 10/07/2026, 10:42:24 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=teacher-primary\n",
  "# [Nest] 25251  - 10/07/2026, 10:42:24 PM    WARN [LlmService] [AI_GATEWAY_CALL_FAILED] modelAlias=teacher-primary latencyMs=0 code=invalid_gateway_response\n",
  "# Subtest: HTTP Chat Adapter rejects heartbeat-only Gateway streams before the tutor appears to answer\n",
  "ok 33 - HTTP Chat Adapter rejects heartbeat-only Gateway streams before the tutor appears to answer\n",
  "  ---\n",
  "  duration_ms: 5.086875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: in-memory Chat Adapter is deterministic and records only Port requests\n",
  "ok 34 - in-memory Chat Adapter is deterministic and records only Port requests\n",
  "  ---\n",
  "  duration_ms: 0.215292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: RAG LLM calls ChatCompletionPort with the alias and preserves answer sources\n",
  "ok 35 - RAG LLM calls ChatCompletionPort with the alias and preserves answer sources\n",
  "  ---\n",
  "  duration_ms: 0.642\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: RAG LLM accepts short replies and rejects only empty Gateway answers\n",
  "ok 36 - RAG LLM accepts short replies and rejects only empty Gateway answers\n",
  "  ---\n",
  "  duration_ms: 0.190167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: V2 Gateway routing is default-off and resolves configured provider:modelCode aliases\n",
  "ok 37 - V2 Gateway routing is default-off and resolves configured provider:modelCode aliases\n",
  "  ---\n",
  "  duration_ms: 0.087583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question coaching inherits the enabled student stream route unless explicitly disabled\n",
  "ok 38 - wrong-question coaching inherits the enabled student stream route unless explicitly disabled\n",
  "  ---\n",
  "  duration_ms: 0.094375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a native card answer pins its stored source and selected option beyond the ordinary history window\n",
  "ok 39 - a native card answer pins its stored source and selected option beyond the ordinary history window\n",
  "  ---\n",
  "  duration_ms: 1.48775\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a native answer cannot select a card from a different session or an unknown option\n",
  "ok 40 - a native answer cannot select a card from a different session or an unknown option\n",
  "  ---\n",
  "  duration_ms: 0.509542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a source card with reused ID but different type cannot be rebound to the submitted type\n",
  "ok 41 - a source card with reused ID but different type cannot be rebound to the submitted type\n",
  "  ---\n",
  "  duration_ms: 0.094792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: ordinary conversation does not query a source card\n",
  "ok 42 - ordinary conversation does not query a source card\n",
  "  ---\n",
  "  duration_ms: 0.115459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: legacy native answers bind only an unambiguous saved card\n",
  "ok 43 - legacy native answers bind only an unambiguous saved card\n",
  "  ---\n",
  "  duration_ms: 0.235417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: fill blank answers preserve the exact saved stem and student expression\n",
  "ok 44 - fill blank answers preserve the exact saved stem and student expression\n",
  "  ---\n",
  "  duration_ms: 0.247291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a future or incomplete assistant message is not a usable source card\n",
  "ok 45 - a future or incomplete assistant message is not a usable source card\n",
  "  ---\n",
  "  duration_ms: 0.210417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: legacy duplicate question IDs outside recent history are never guessed\n",
  "ok 46 - legacy duplicate question IDs outside recent history are never guessed\n",
  "  ---\n",
  "  duration_ms: 0.108459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: legacy binding rejects 201 queried cards even when only one matches the submitted ID\n",
  "ok 47 - legacy binding rejects 201 queried cards even when only one matches the submitted ID\n",
  "  ---\n",
  "  duration_ms: 0.401083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: legacy binding accepts a unique legal card at the end of exactly 200 queried cards\n",
  "ok 48 - legacy binding accepts a unique legal card at the end of exactly 200 queried cards\n",
  "  ---\n",
  "  duration_ms: 0.602959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: an explicit source message ID binds directly even when over 200 saved cards exist\n",
  "ok 49 - an explicit source message ID binds directly even when over 200 saved cards exist\n",
  "  ---\n",
  "  duration_ms: 0.175958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 25283  - 10/07/2026, 10:42:26 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=70d89c7d-950a-4544-9188-0d97275964e4 mode=chat provider=openai modelCode=fixture-7 stage=request_sent elapsedMs=0\n",
  "# [Nest] 25283  - 10/07/2026, 10:42:26 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=70d89c7d-950a-4544-9188-0d97275964e4 mode=chat provider=openai modelCode=fixture-7 stage=response_headers elapsedMs=1 status=503\n",
  "# [Nest] 25283  - 10/07/2026, 10:42:26 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=b2937dcb-e9a2-4a0a-ae52-bc1602eed258 mode=chat provider=openai modelCode=fixture-7 stage=request_sent elapsedMs=0\n",
  "# [Nest] 25283  - 10/07/2026, 10:42:26 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=7 sourceFiles=[\"fixture.txt\"]\n",
  "# [Nest] 25283  - 10/07/2026, 10:42:26 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=041face1-2984-452b-ad20-7374fe413229 mode=chat provider=openai modelCode=fixture-7 stage=request_sent elapsedMs=0\n",
  "# [Nest] 25283  - 10/07/2026, 10:42:26 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=041face1-2984-452b-ad20-7374fe413229 mode=chat provider=openai modelCode=fixture-7 stage=response_headers elapsedMs=1 status=503\n",
  "# [Nest] 25283  - 10/07/2026, 10:42:26 PM    WARN [LlmService] [LLM] DB model fixture-7 failed\n",
  "# [Nest] 25283  - 10/07/2026, 10:42:26 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=7 sourceFiles=[\"fixture.txt\"]\n",
  "# [Nest] 25283  - 10/07/2026, 10:42:26 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=e3d85f43-51d5-4d6e-a50a-52016c865344 mode=chat provider=openai modelCode=fixture-8 stage=request_sent elapsedMs=0\n",
  "# [Nest] 25283  - 10/07/2026, 10:42:26 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=e3d85f43-51d5-4d6e-a50a-52016c865344 mode=chat provider=openai modelCode=fixture-8 stage=response_headers elapsedMs=1 status=200\n",
  "# [Nest] 25283  - 10/07/2026, 10:42:26 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=e3d85f43-51d5-4d6e-a50a-52016c865344 mode=chat provider=openai modelCode=fixture-8 stage=response_body elapsedMs=1\n",
  "# [Nest] 25283  - 10/07/2026, 10:42:26 PM     LOG [LlmService] [LLM] Using DB-configured model\n",
  "# Subtest: model compares a saved card only after an independent reference, selection=C\n",
  "ok 50 - model compares a saved card only after an independent reference, selection=C\n",
  "  ---\n",
  "  duration_ms: 1.591833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: model compares a saved card only after an independent reference, selection=A\n",
  "ok 51 - model compares a saved card only after an independent reference, selection=A\n",
  "  ---\n",
  "  duration_ms: 0.251167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: model-stream compares a saved card only after an independent reference, selection=C\n",
  "ok 52 - model-stream compares a saved card only after an independent reference, selection=C\n",
  "  ---\n",
  "  duration_ms: 0.23675\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: model-stream compares a saved card only after an independent reference, selection=A\n",
  "ok 53 - model-stream compares a saved card only after an independent reference, selection=A\n",
  "  ---\n",
  "  duration_ms: 0.116\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: gateway compares a saved card only after an independent reference, selection=C\n",
  "ok 54 - gateway compares a saved card only after an independent reference, selection=C\n",
  "  ---\n",
  "  duration_ms: 0.150292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: gateway compares a saved card only after an independent reference, selection=A\n",
  "ok 55 - gateway compares a saved card only after an independent reference, selection=A\n",
  "  ---\n",
  "  duration_ms: 0.080959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: gateway-stream compares a saved card only after an independent reference, selection=C\n",
  "ok 56 - gateway-stream compares a saved card only after an independent reference, selection=C\n",
  "  ---\n",
  "  duration_ms: 0.233125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: gateway-stream compares a saved card only after an independent reference, selection=A\n",
  "ok 57 - gateway-stream compares a saved card only after an independent reference, selection=A\n",
  "  ---\n",
  "  duration_ms: 0.137375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: default compares a saved card only after an independent reference, selection=C\n",
  "ok 58 - default compares a saved card only after an independent reference, selection=C\n",
  "  ---\n",
  "  duration_ms: 0.399292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: default compares a saved card only after an independent reference, selection=A\n",
  "ok 59 - default compares a saved card only after an independent reference, selection=A\n",
  "  ---\n",
  "  duration_ms: 0.3795\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uncertain or malformed reference stays pending: {\"answer\":null}\n",
  "ok 60 - uncertain or malformed reference stays pending: {\"answer\":null}\n",
  "  ---\n",
  "  duration_ms: 0.334083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uncertain or malformed reference stays pending: {\"answer\":\"Z\"}\n",
  "ok 61 - uncertain or malformed reference stays pending: {\"answer\":\"Z\"}\n",
  "  ---\n",
  "  duration_ms: 0.0735\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uncertain or malformed reference stays pending: {\"answer\":\"C\",\"reason\":\"先错后对\"}\n",
  "ok 62 - uncertain or malformed reference stays pending: {\"answer\":\"C\",\"reason\":\"先错后对\"}\n",
  "  ---\n",
  "  duration_ms: 0.089625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uncertain or malformed reference stays pending: C\n",
  "ok 63 - uncertain or malformed reference stays pending: C\n",
  "  ---\n",
  "  duration_ms: 0.056458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uncertain or malformed reference stays pending: ```json\\\\n{\"answer\":\"C\"}\\\\n```\n",
  "ok 64 - uncertain or malformed reference stays pending: ```json\\\\n{\"answer\":\"C\"}\\\\n```\n",
  "  ---\n",
  "  duration_ms: 0.052459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: duplicate reference keys stay pending: {\"answer\":\"C\",\"answer\":\"C\"}\n",
  "ok 65 - duplicate reference keys stay pending: {\"answer\":\"C\",\"answer\":\"C\"}\n",
  "  ---\n",
  "  duration_ms: 0.093292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: duplicate reference keys stay pending: {\"answer\":\"A\",\"answer\":\"C\"}\n",
  "ok 66 - duplicate reference keys stay pending: {\"answer\":\"A\",\"answer\":\"C\"}\n",
  "  ---\n",
  "  duration_ms: 0.085292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: duplicate reference keys stay pending: {\"answer\":\"A\",\"\\\\u0061nswer\":\"C\"}\n",
  "ok 67 - duplicate reference keys stay pending: {\"answer\":\"A\",\"\\\\u0061nswer\":\"C\"}\n",
  "  ---\n",
  "  duration_ms: 0.0515\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: duplicate reference keys stay pending: {\"\\\\u0061nswer\":\"C\",\"answer\":\"C\"}\n",
  "ok 68 - duplicate reference keys stay pending: {\"\\\\u0061nswer\":\"C\",\"answer\":\"C\"}\n",
  "  ---\n",
  "  duration_ms: 0.108\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a valid single escaped reference key and value remain usable\n",
  "ok 69 - a valid single escaped reference key and value remain usable\n",
  "  ---\n",
  "  duration_ms: 0.059167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: default native reference failure calls only the first adapter and offers a pending new card\n",
  "ok 70 - default native reference failure calls only the first adapter and offers a pending new card\n",
  "  ---\n",
  "  duration_ms: 25.339875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: default native reference cancellation propagates and never calls a fallback adapter\n",
  "ok 71 - default native reference cancellation propagates and never calls a fallback adapter\n",
  "  ---\n",
  "  duration_ms: 0.531417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: ordinary default chat retains fallback to the next database model\n",
  "ok 72 - ordinary default chat retains fallback to the next database model\n",
  "  ---\n",
  "  duration_ms: 2.887625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: solver failure remains pending and cancellation never becomes feedback\n",
  "ok 73 - solver failure remains pending and cancellation never becomes feedback\n",
  "  ---\n",
  "  duration_ms: 0.266458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: cancellation during reference solving or before reading the stream exposes no retry card\n",
  "ok 74 - cancellation during reference solving or before reading the stream exposes no retry card\n",
  "  ---\n",
  "  duration_ms: 0.190917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: pending result offers a new attempt that binds its saved source and can be independently checked\n",
  "ok 75 - pending result offers a new attempt that binds its saved source and can be independently checked\n",
  "  ---\n",
  "  duration_ms: 0.588\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 25289  - 10/07/2026, 10:42:26 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25289  - 10/07/2026, 10:42:26 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=6244 contextChars=0 questionChars=16 historyMessages=0\n",
  "# [Nest] 25289  - 10/07/2026, 10:42:26 PM     LOG [LlmService] [answerWithModel] chunks为空，将使用LLM自身知识回答（无RAG上下文）\n",
  "# [Nest] 25289  - 10/07/2026, 10:42:26 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25289  - 10/07/2026, 10:42:26 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation systemChars=0 contextChars=0 questionChars=1 historyMessages=0\n",
  "# [Nest] 25289  - 10/07/2026, 10:42:26 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldStrictRule=false\n",
  "# [Nest] 25289  - 10/07/2026, 10:42:26 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldNotFoundRule=false\n",
  "# [Nest] 25289  - 10/07/2026, 10:42:26 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsBoundInstruction=false\n",
  "# [Nest] 25289  - 10/07/2026, 10:42:26 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesCount=1\n",
  "# [Nest] 25289  - 10/07/2026, 10:42:26 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesRoles=[\"user\"]\n",
  "# [Nest] 25289  - 10/07/2026, 10:42:26 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] questionChars=1\n",
  "# [Nest] 25289  - 10/07/2026, 10:42:26 PM     LOG [LlmService] [AI_CALL_START] modelId=1 provider=ollama modelCode=synthetic\n",
  "# [Nest] 25289  - 10/07/2026, 10:42:26 PM     LOG [LlmService] [AI_CALL_SUCCESS] modelId=1 provider=ollama modelCode=synthetic statusCode=200 latencyMs=0 responseLength=2\n",
  "# [Nest] 25289  - 10/07/2026, 10:42:26 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# Subtest: 普通教练上下文及模型分别统计，正文与学生标识不入观测\n",
  "ok 76 - 普通教练上下文及模型分别统计，正文与学生标识不入观测\n",
  "  ---\n",
  "  duration_ms: 1.962542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通模型非流式与网关流式各记录一次\n",
  "ok 77 - 普通模型非流式与网关流式各记录一次\n",
  "  ---\n",
  "  duration_ms: 0.764292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 上下文失败仍抛原错，正式任务不被当成普通对话统计\n",
  "ok 78 - 上下文失败仍抛原错，正式任务不被当成普通对话统计\n",
  "  ---\n",
  "  duration_ms: 0.44825\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: GLM 按顺序接收全部原图，只识别不解题\n",
  "ok 79 - GLM 按顺序接收全部原图，只识别不解题\n",
  "  ---\n",
  "  duration_ms: 0.736834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 直连识图沿用适配器及独立 60 秒总超时\n",
  "ok 80 - 直连识图沿用适配器及独立 60 秒总超时\n",
  "  ---\n",
  "  duration_ms: 29.002709\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 识图失败安全提示，取消独立统计\n",
  "ok 81 - 识图失败安全提示，取消独立统计\n",
  "  ---\n",
  "  duration_ms: 0.620917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 只读取 chat 原图，拒绝路径穿越、伪图和软链接\n",
  "ok 82 - 只读取 chat 原图，拒绝路径穿越、伪图和软链接\n",
  "  ---\n",
  "  duration_ms: 1.527917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 识图异常向上传递，已停止请求不再发起识图\n",
  "ok 83 - 识图异常向上传递，已停止请求不再发起识图\n",
  "  ---\n",
  "  duration_ms: 0.114041\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 25353  - 10/07/2026, 10:42:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 25353  - 10/07/2026, 10:42:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 25353  - 10/07/2026, 10:42:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 25353  - 10/07/2026, 10:42:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 25353  - 10/07/2026, 10:42:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 25353  - 10/07/2026, 10:42:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 25353  - 10/07/2026, 10:42:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 25353  - 10/07/2026, 10:42:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 25353  - 10/07/2026, 10:42:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 25353  - 10/07/2026, 10:42:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 25353  - 10/07/2026, 10:42:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 25353  - 10/07/2026, 10:42:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 25353  - 10/07/2026, 10:42:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 25353  - 10/07/2026, 10:42:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 25353  - 10/07/2026, 10:42:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# Subtest: 项目指令作为受限系统配置传入，不伪装成学生历史消息\n",
  "ok 84 - 项目指令作为受限系统配置传入，不伪装成学生历史消息\n",
  "  ---\n",
  "  duration_ms: 1.807417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 授权选库去重，每轮刷新背景和指令，保留短指令且过滤禁用项\n",
  "ok 85 - 授权选库去重，每轮刷新背景和指令，保留短指令且过滤禁用项\n",
  "  ---\n",
  "  duration_ms: 0.505042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 历史按时间恢复、保留用户原话和模型不确定说明，只清理旧引用尾注\n",
  "ok 86 - 历史按时间恢复、保留用户原话和模型不确定说明，只清理旧引用尾注\n",
  "  ---\n",
  "  duration_ms: 0.216083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 历史有预算，附件空消息保留占位，正式任务不混入普通聊天背景\n",
  "ok 87 - 历史有预算，附件空消息保留占位，正式任务不混入普通聊天背景\n",
  "  ---\n",
  "  duration_ms: 0.335\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通聊天提示词包含教师约定、背景和资料，明确闲聊及教材依据边界\n",
  "ok 88 - 普通聊天提示词包含教师约定、背景和资料，明确闲聊及教材依据边界\n",
  "  ---\n",
  "  duration_ms: 0.107042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 识图选择按同会话及当前轮次边界读取，全文有独立预算，过长时不伪装完整题面\n",
  "ok 89 - 识图选择按同会话及当前轮次边界读取，全文有独立预算，过长时不伪装完整题面\n",
  "  ---\n",
  "  duration_ms: 0.311458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 只接受服务端用户消息 sources 的完整识别快照，附件字段与未完成结果不构成识图证据\n",
  "ok 90 - 只接受服务端用户消息 sources 的完整识别快照，附件字段与未完成结果不构成识图证据\n",
  "  ---\n",
  "  duration_ms: 0.055917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 明确首图指向才查询最初图，从最开始讲新题只使用当前图片\n",
  "ok 91 - 明确首图指向才查询最初图，从最开始讲新题只使用当前图片\n",
  "  ---\n",
  "  duration_ms: 0.626667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 25387  - 10/07/2026, 10:42:31 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25387  - 10/07/2026, 10:42:31 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=0 contextChars=0 questionChars=3 historyMessages=0\n",
  "# [Nest] 25387  - 10/07/2026, 10:42:31 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=0fc43e1c-1d5d-4f84-8a65-3111ce6ba09c mode=stream provider=ollama modelCode=synthetic stage=request_sent elapsedMs=0\n",
  "# [Nest] 25387  - 10/07/2026, 10:42:31 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=0fc43e1c-1d5d-4f84-8a65-3111ce6ba09c mode=stream provider=ollama modelCode=synthetic stage=response_headers elapsedMs=14 status=200\n",
  "# [Nest] 25387  - 10/07/2026, 10:42:31 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=0fc43e1c-1d5d-4f84-8a65-3111ce6ba09c mode=stream provider=ollama modelCode=synthetic stage=first_content elapsedMs=14\n",
  "# [Nest] 25387  - 10/07/2026, 10:42:32 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25387  - 10/07/2026, 10:42:32 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=0 contextChars=0 questionChars=4 historyMessages=0\n",
  "# [Nest] 25387  - 10/07/2026, 10:42:32 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=a611fd49-0f87-45f6-bae8-140f06e5bd15 mode=stream provider=ollama modelCode=synthetic stage=request_sent elapsedMs=0\n",
  "# Subtest: 首段已输出后，回答可以超过首段等待时限继续输出；实际 HTTP 流\n",
  "ok 92 - 首段已输出后，回答可以超过首段等待时限继续输出；实际 HTTP 流\n",
  "  ---\n",
  "  duration_ms: 1224.469458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 25387  - 10/07/2026, 10:42:32 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=a611fd49-0f87-45f6-bae8-140f06e5bd15 mode=stream provider=ollama modelCode=synthetic stage=response_headers elapsedMs=4 status=200\n",
  "# [Nest] 25387  - 10/07/2026, 10:42:32 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=a611fd49-0f87-45f6-bae8-140f06e5bd15 mode=stream provider=ollama modelCode=synthetic stage=first_content elapsedMs=4\n",
  "# [Nest] 25387  - 10/07/2026, 10:42:32 PM    WARN [LlmService] {\"event\":\"coach_provider_stream_failed\",\"requestId\":\"a611fd49-0f87-45f6-bae8-140f06e5bd15\",\"provider\":\"ollama\",\"modelCode\":\"synthetic\",\"reason\":\"cancelled\",\"elapsedMs\":7}\n",
  "# Subtest: 直连停止信号关闭实际 HTTP 上游连接\n",
  "ok 93 - 直连停止信号关闭实际 HTTP 上游连接\n",
  "  ---\n",
  "  duration_ms: 9.694833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 25387  - 10/07/2026, 10:42:32 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25387  - 10/07/2026, 10:42:32 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=0 contextChars=0 questionChars=4 historyMessages=0\n",
  "# [Nest] 25387  - 10/07/2026, 10:42:32 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=090eca76-8b91-40d4-a293-dbc6eef42df3 mode=stream provider=ollama modelCode=synthetic stage=request_sent elapsedMs=0\n",
  "# Subtest: 网关停止信号关闭实际 HTTP 上游连接\n",
  "ok 94 - 网关停止信号关闭实际 HTTP 上游连接\n",
  "  ---\n",
  "  duration_ms: 3.993542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 25387  - 10/07/2026, 10:42:32 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=090eca76-8b91-40d4-a293-dbc6eef42df3 mode=stream provider=ollama modelCode=synthetic stage=response_headers elapsedMs=2 status=200\n",
  "# [Nest] 25387  - 10/07/2026, 10:42:32 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=090eca76-8b91-40d4-a293-dbc6eef42df3 mode=stream provider=ollama modelCode=synthetic stage=first_content elapsedMs=2\n",
  "# [Nest] 25387  - 10/07/2026, 10:42:32 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25387  - 10/07/2026, 10:42:32 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=0 contextChars=0 questionChars=4 historyMessages=0\n",
  "# [Nest] 25387  - 10/07/2026, 10:42:32 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=f6d16b37-b5fa-4619-8534-06ccd326e31e mode=stream provider=ollama modelCode=synthetic stage=request_sent elapsedMs=0\n",
  "# Subtest: 消费者结束迭代也关闭上游，不等待总超时\n",
  "ok 95 - 消费者结束迭代也关闭上游，不等待总超时\n",
  "  ---\n",
  "  duration_ms: 32.814625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 25387  - 10/07/2026, 10:42:32 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=f6d16b37-b5fa-4619-8534-06ccd326e31e mode=stream provider=ollama modelCode=synthetic stage=response_headers elapsedMs=1 status=200\n",
  "# [Nest] 25387  - 10/07/2026, 10:42:32 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=f6d16b37-b5fa-4619-8534-06ccd326e31e mode=stream provider=ollama modelCode=synthetic stage=first_content elapsedMs=1\n",
  "# [Nest] 25387  - 10/07/2026, 10:42:32 PM    WARN [LlmService] {\"event\":\"coach_provider_stream_failed\",\"requestId\":\"f6d16b37-b5fa-4619-8534-06ccd326e31e\",\"provider\":\"ollama\",\"modelCode\":\"synthetic\",\"reason\":\"stream_interrupted\",\"elapsedMs\":1}\n",
  "# [Nest] 25387  - 10/07/2026, 10:42:32 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25387  - 10/07/2026, 10:42:32 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=0 contextChars=0 questionChars=2 historyMessages=0\n",
  "# [Nest] 25387  - 10/07/2026, 10:42:32 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=89bfe48e-f459-4128-aa23-c29d195d5e47 mode=stream provider=ollama modelCode=synthetic stage=request_sent elapsedMs=0\n",
  "# Subtest: 上游半段后关闭，不能作为完整回答返回\n",
  "ok 96 - 上游半段后关闭，不能作为完整回答返回\n",
  "  ---\n",
  "  duration_ms: 2.59875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 25387  - 10/07/2026, 10:42:32 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=89bfe48e-f459-4128-aa23-c29d195d5e47 mode=stream provider=ollama modelCode=synthetic stage=response_headers elapsedMs=154 status=200\n",
  "# [Nest] 25387  - 10/07/2026, 10:42:32 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=89bfe48e-f459-4128-aa23-c29d195d5e47 mode=stream provider=ollama modelCode=synthetic stage=first_content elapsedMs=154\n",
  "# Subtest: 配置总期限较长时，首正文不能被适配器默认短期限提前截断\n",
  "ok 97 - 配置总期限较长时，首正文不能被适配器默认短期限提前截断\n",
  "  ---\n",
  "  duration_ms: 154.482917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: PostgreSQL: step 4 requires every correction to belong to the current assessment\n",
  "ok 98 - PostgreSQL: step 4 requires every correction to belong to the current assessment\n",
  "  ---\n",
  "  duration_ms: 167.668084\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: all correction rows missing\n",
  "ok 99 - five-step evidence: all correction rows missing\n",
  "  ---\n",
  "  duration_ms: 1.401208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: only some correction rows exist\n",
  "ok 100 - five-step evidence: only some correction rows exist\n",
  "  ---\n",
  "  duration_ms: 0.24025\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: resolved rows from another assessment do not count\n",
  "ok 101 - five-step evidence: resolved rows from another assessment do not count\n",
  "  ---\n",
  "  duration_ms: 0.16\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: invalid snapshot entries cannot be silently filtered away\n",
  "ok 102 - five-step evidence: invalid snapshot entries cannot be silently filtered away\n",
  "  ---\n",
  "  duration_ms: 0.10625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: null outcome is not all-correct evidence\n",
  "ok 103 - five-step evidence: null outcome is not all-correct evidence\n",
  "  ---\n",
  "  duration_ms: 0.164625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: empty result items cannot complete a nonempty quiz\n",
  "ok 104 - five-step evidence: empty result items cannot complete a nonempty quiz\n",
  "  ---\n",
  "  duration_ms: 0.093667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: duplicate result items are rejected\n",
  "ok 105 - five-step evidence: duplicate result items are rejected\n",
  "  ---\n",
  "  duration_ms: 0.132375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: invalid question references cannot disappear from the obligation set\n",
  "ok 106 - five-step evidence: invalid question references cannot disappear from the obligation set\n",
  "  ---\n",
  "  duration_ms: 0.093542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: unsafe numeric references are rejected\n",
  "ok 107 - five-step evidence: unsafe numeric references are rejected\n",
  "  ---\n",
  "  duration_ms: 0.523958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: pending written result blocks even if summary flag is false\n",
  "ok 108 - five-step evidence: pending written result blocks even if summary flag is false\n",
  "  ---\n",
  "  duration_ms: 0.393834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: outcome for different questions is rejected\n",
  "ok 109 - five-step evidence: outcome for different questions is rejected\n",
  "  ---\n",
  "  duration_ms: 0.173208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: all correct remains eligible without correction rows\n",
  "ok 110 - five-step evidence: all correct remains eligible without correction rows\n",
  "  ---\n",
  "  duration_ms: 0.245833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: every same-assessment correction resolved unlocks reflection\n",
  "ok 111 - five-step evidence: every same-assessment correction resolved unlocks reflection\n",
  "  ---\n",
  "  duration_ms: 0.124791\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: conflicting duplicate corrections remain unresolved\n",
  "ok 112 - five-step evidence: conflicting duplicate corrections remain unresolved\n",
  "  ---\n",
  "  duration_ms: 0.349375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: retry after missing obligations are repaired succeeds\n",
  "ok 113 - five-step evidence: retry after missing obligations are repaired succeeds\n",
  "  ---\n",
  "  duration_ms: 0.179666\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: five-step evidence: safe projection counts missing corrections\n",
  "ok 114 - five-step evidence: safe projection counts missing corrections\n",
  "  ---\n",
  "  duration_ms: 0.103833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: post-class submission retry repairs a partial wrong-question write without duplicates\n",
  "ok 115 - post-class submission retry repairs a partial wrong-question write without duplicates\n",
  "  ---\n",
  "  duration_ms: 1.11625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: post-class evidence: CAS loser accepts the initialized current-assessment winner without another revision\n",
  "ok 116 - post-class evidence: CAS loser accepts the initialized current-assessment winner without another revision\n",
  "  ---\n",
  "  duration_ms: 0.191166\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: PostgreSQL: five-step reflection is atomic, attempt-bound and concurrency safe\n",
  "ok 117 - PostgreSQL: five-step reflection is atomic, attempt-bound and concurrency safe\n",
  "  ---\n",
  "  duration_ms: 94.005583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reflection: both writes succeed, trimmed answers persist and revision is unchanged\n",
  "ok 118 - reflection: both writes succeed, trimmed answers persist and revision is unchanged\n",
  "  ---\n",
  "  duration_ms: 1.365625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reflection: failed answer write rolls back the newly created card and retry can save\n",
  "ok 119 - reflection: failed answer write rolls back the newly created card and retry can save\n",
  "  ---\n",
  "  duration_ms: 0.3975\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reflection: old empty card is incomplete and retry repairs it\n",
  "ok 120 - reflection: old empty card is incomplete and retry repairs it\n",
  "  ---\n",
  "  duration_ms: 0.242583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reflection: an exact attempt card wins when both unbound title formats exist\n",
  "ok 121 - reflection: an exact attempt card wins when both unbound title formats exist\n",
  "  ---\n",
  "  duration_ms: 0.123625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reflection: a malformed existing answer record is not completion evidence\n",
  "ok 122 - reflection: a malformed existing answer record is not completion evidence\n",
  "  ---\n",
  "  duration_ms: 0.198042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reflection: identical retry replays the saved card without a second answer record\n",
  "ok 123 - reflection: identical retry replays the saved card without a second answer record\n",
  "  ---\n",
  "  duration_ms: 0.109709\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reflection: different retry is a conflict, not a false success or overwrite\n",
  "ok 124 - reflection: different retry is a conflict, not a false success or overwrite\n",
  "  ---\n",
  "  duration_ms: 0.32675\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reflection: concurrent identical requests share one persisted result under serialized transactions\n",
  "ok 125 - reflection: concurrent identical requests share one persisted result under serialized transactions\n",
  "  ---\n",
  "  duration_ms: 0.137208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reflection: stale learning state is rejected inside the write transaction\n",
  "ok 126 - reflection: stale learning state is rejected inside the write transaction\n",
  "  ---\n",
  "  duration_ms: 0.246125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reflection: a different round cannot satisfy this five-step attempt\n",
  "ok 127 - reflection: a different round cannot satisfy this five-step attempt\n",
  "  ---\n",
  "  duration_ms: 0.275042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reflection: a new five-step card does not claim the coach reflection source round\n",
  "ok 128 - reflection: a new five-step card does not claim the coach reflection source round\n",
  "  ---\n",
  "  duration_ms: 0.109875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reflection: a legacy five-step card from this attempt remains valid after upgrade\n",
  "ok 129 - reflection: a legacy five-step card from this attempt remains valid after upgrade\n",
  "  ---\n",
  "  duration_ms: 0.067791\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reflection: a legacy five-step card from an earlier attempt cannot complete this attempt\n",
  "ok 130 - reflection: a legacy five-step card from an earlier attempt cannot complete this attempt\n",
  "  ---\n",
  "  duration_ms: 0.054334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: isolated acceptance fixture: practice outcome persists and is absent from yesterday\n",
  "ok 131 - isolated acceptance fixture: practice outcome persists and is absent from yesterday # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.336209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: real HTTP login, role authorization, date validation and private report response\n",
  "ok 132 - real HTTP login, role authorization, date validation and private report response # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.303166\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: isolated PostgreSQL: durable progress, cross-day report and learner isolation\n",
  "ok 133 - isolated PostgreSQL: durable progress, cross-day report and learner isolation # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.302291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Shanghai dates: today, exact 90 days, invalid dates, future and incomplete ranges\n",
  "ok 134 - Shanghai dates: today, exact 90 days, invalid dates, future and incomplete ranges\n",
  "  ---\n",
  "  duration_ms: 1.275958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: navigation does not advance evidence; practice success alone awaits reflection\n",
  "ok 135 - navigation does not advance evidence; practice success alone awaits reflection\n",
  "  ---\n",
  "  duration_ms: 0.335291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: cross-day completion is not backfilled; uploads, handled questions and backlog are separate\n",
  "ok 136 - cross-day completion is not backfilled; uploads, handled questions and backlog are separate\n",
  "  ---\n",
  "  duration_ms: 5.622\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: old mutable states cannot fabricate history or zeros; query failures propagate\n",
  "ok 137 - old mutable states cannot fabricate history or zeros; query failures propagate\n",
  "  ---\n",
  "  duration_ms: 0.500709\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: history and coaching state share CAS; exact stored state can be reused by pending dialogue\n",
  "ok 138 - history and coaching state share CAS; exact stored state can be reused by pending dialogue\n",
  "  ---\n",
  "  duration_ms: 0.2695\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: practice evidence is independent of completion, chronological and never inferred from navigation\n",
  "ok 139 - practice evidence is independent of completion, chronological and never inferred from navigation\n",
  "  ---\n",
  "  duration_ms: 0.246917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: dialogue requires a terminal assessment; a later failed practice can coexist with completed flow\n",
  "ok 140 - dialogue requires a terminal assessment; a later failed practice can coexist with completed flow\n",
  "  ---\n",
  "  duration_ms: 0.263458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: legacy snapshots accept explicit success, not false flags or completion alone\n",
  "ok 141 - legacy snapshots accept explicit success, not false flags or completion alone\n",
  "  ---\n",
  "  duration_ms: 0.20075\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: topic labels prefer curriculum, otherwise use only bounded saved AI labels\n",
  "ok 142 - topic labels prefer curriculum, otherwise use only bounded saved AI labels\n",
  "  ---\n",
  "  duration_ms: 0.541208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: legacy terminal assessments remain visible without being backdated or hiding confirmed activity\n",
  "ok 143 - legacy terminal assessments remain visible without being backdated or hiding confirmed activity\n",
  "  ---\n",
  "  duration_ms: 0.365667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: submitted five-question sets supply dated practice evidence; navigation and empty assessments do not\n",
  "ok 144 - submitted five-question sets supply dated practice evidence; navigation and empty assessments do not\n",
  "  ---\n",
  "  duration_ms: 0.187333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: future submissions cannot leak into dated results, and conflicting undated outcomes stay unverified\n",
  "ok 145 - future submissions cannot leak into dated results, and conflicting undated outcomes stay unverified\n",
  "  ---\n",
  "  duration_ms: 0.0785\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: guardian wrong summary authorizes before Source and returns unavailable only after an allowed Source failure\n",
  "ok 146 - guardian wrong summary authorizes before Source and returns unavailable only after an allowed Source failure\n",
  "  ---\n",
  "  duration_ms: 2.819458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Prisma Source groups by wrongCount, not isMastered, across overlapping knowledge points without leaking IDs\n",
  "ok 147 - Prisma Source groups by wrongCount, not isMastered, across overlapping knowledge points without leaking IDs\n",
  "  ---\n",
  "  duration_ms: 6.235125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Source fails closed for duplicate wrong-question IDs and unsafe learner refs\n",
  "ok 148 - Source fails closed for duplicate wrong-question IDs and unsafe learner refs\n",
  "  ---\n",
  "  duration_ms: 0.59675\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: guardian wrong summary asks LearningAccess with its dedicated capability\n",
  "ok 149 - guardian wrong summary asks LearningAccess with its dedicated capability\n",
  "  ---\n",
  "  duration_ms: 0.500833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Handler strips no Source fields: malformed or extra Source output becomes unavailable\n",
  "ok 150 - Handler strips no Source fields: malformed or extra Source output becomes unavailable\n",
  "  ---\n",
  "  duration_ms: 0.162209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Handler fails closed when a same-name Source result belongs to another learner\n",
  "ok 151 - Handler fails closed when a same-name Source result belongs to another learner\n",
  "  ---\n",
  "  duration_ms: 0.098208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Source fail-closes malformed question, subject, point, counter and timestamp variants\n",
  "ok 152 - Source fail-closes malformed question, subject, point, counter and timestamp variants\n",
  "  ---\n",
  "  duration_ms: 0.504375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Source returns current empty set with canonical Clock and does not use isMastered\n",
  "ok 153 - Source returns current empty set with canonical Clock and does not use isMastered\n",
  "  ---\n",
  "  duration_ms: 0.078833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Source uses wrongCount, maximum updatedAt, and zh-Hans-CN names for two distinct subjects\n",
  "ok 154 - Source uses wrongCount, maximum updatedAt, and zh-Hans-CN names for two distinct subjects\n",
  "  ---\n",
  "  duration_ms: 0.848917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Source fail-closes same display names that resolve to different subject or knowledge-point identities\n",
  "ok 155 - Source fail-closes same display names that resolve to different subject or knowledge-point identities\n",
  "  ---\n",
  "  duration_ms: 0.750417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: guardian summary rejects unbound, inactive, and unauditable access without calling Source\n",
  "ok 156 - guardian summary rejects unbound, inactive, and unauditable access without calling Source\n",
  "  ---\n",
  "  duration_ms: 0.409875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: guardian summary denies pending, rejected, and revoked bindings before Source reads\n",
  "ok 157 - guardian summary denies pending, rejected, and revoked bindings before Source reads\n",
  "  ---\n",
  "  duration_ms: 1.425208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: coach action HTTP routes bind only the current student, opaque round/action refs and command context\n",
  "ok 158 - coach action HTTP routes bind only the current student, opaque round/action refs and command context\n",
  "  ---\n",
  "  duration_ms: 0.936125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: completed lesson reflection creates one durable action, and today-learning reminds only after three missed scheduled days\n",
  "ok 159 - completed lesson reflection creates one durable action, and today-learning reminds only after three missed scheduled days\n",
  "  ---\n",
  "  duration_ms: 12.461333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a reflection cannot be attached to another learner or an unfinished learning round\n",
  "ok 160 - a reflection cannot be attached to another learner or an unfinished learning round\n",
  "  ---\n",
  "  duration_ms: 0.839875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: learning-core 深路径 import 只减不增（\\#474 依赖边界棘轮）\n",
  "ok 161 - learning-core 深路径 import 只减不增（\\#474 依赖边界棘轮）\n",
  "  ---\n",
  "  duration_ms: 54.897667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a resolved correction records evidence and advances to variant practice through LearningUnit\n",
  "ok 162 - a resolved correction records evidence and advances to variant practice through LearningUnit\n",
  "  ---\n",
  "  duration_ms: 7.57625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: an incorrect correction remains unresolved and asks the learner to retry\n",
  "ok 163 - an incorrect correction remains unresolved and asks the learner to retry\n",
  "  ---\n",
  "  duration_ms: 0.242458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a correct variant practice returns the learner to a new three-question assessment\n",
  "ok 164 - a correct variant practice returns the learner to a new three-question assessment\n",
  "  ---\n",
  "  duration_ms: 0.455834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 2/3 assessment flows through wrong question, correction and variant practice via one public Interface\n",
  "ok 165 - 2/3 assessment flows through wrong question, correction and variant practice via one public Interface\n",
  "  ---\n",
  "  duration_ms: 0.749625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: LearningUnit atomically updates a correction, review and evidence, then replays it\n",
  "ok 166 - LearningUnit atomically updates a correction, review and evidence, then replays it\n",
  "  ---\n",
  "  duration_ms: 8.98775\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a changed lifecycle question source blocks the correction before Review or Evidence is written\n",
  "ok 167 - a changed lifecycle question source blocks the correction before Review or Evidence is written\n",
  "  ---\n",
  "  duration_ms: 0.177834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a correction receipt replay revalidates its lifecycle source before reading the legacy answer\n",
  "ok 168 - a correction receipt replay revalidates its lifecycle source before reading the legacy answer\n",
  "  ---\n",
  "  duration_ms: 0.095916\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 首次学习：无历史会话时可标记第一步不适用并进入引导学习\n",
  "ok 169 - 首次学习：无历史会话时可标记第一步不适用并进入引导学习\n",
  "  ---\n",
  "  duration_ms: 0.729667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 存在历史学习会话时不允许标记第一步不适用\n",
  "ok 170 - 存在历史学习会话时不允许标记第一步不适用\n",
  "  ---\n",
  "  duration_ms: 0.24575\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 课前小测未完成不能完成第一步；完成后进入第二步\n",
  "ok 171 - 课前小测未完成不能完成第一步；完成后进入第二步\n",
  "  ---\n",
  "  duration_ms: 0.29475\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 越步请求被拒绝\n",
  "ok 172 - 越步请求被拒绝\n",
  "  ---\n",
  "  duration_ms: 0.164334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 乐观并发：revision 不匹配时拒绝并提示刷新\n",
  "ok 173 - 乐观并发：revision 不匹配时拒绝并提示刷新\n",
  "  ---\n",
  "  duration_ms: 0.132584\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 引导学习需有教学快照且每个知识点完成理解与应用\n",
  "ok 174 - 引导学习需有教学快照且每个知识点完成理解与应用\n",
  "  ---\n",
  "  duration_ms: 0.400875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 课后小测：简答待判定与错题未订正都会阻断第五步\n",
  "ok 175 - 课后小测：简答待判定与错题未订正都会阻断第五步\n",
  "  ---\n",
  "  duration_ms: 0.578167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 反思保存成功后第五步完成并落完成时间\n",
  "ok 176 - 反思保存成功后第五步完成并落完成时间\n",
  "  ---\n",
  "  duration_ms: 1.148292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 刷新/重登录后 read 恢复同一轮进度，不重复建轮\n",
  "ok 177 - 刷新/重登录后 read 恢复同一轮进度，不重复建轮\n",
  "  ---\n",
  "  duration_ms: 0.429\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 安全投影只暴露步骤与摘要，不含私有对话或原始作答\n",
  "ok 178 - 安全投影只暴露步骤与摘要，不含私有对话或原始作答\n",
  "  ---\n",
  "  duration_ms: 1.043125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=7\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=7\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=7\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=7\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=7\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=8\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=8\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=8\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=8\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [answerWithModel] chunks为空，将使用LLM自身知识回答（无RAG上下文）\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation systemChars=6244 contextChars=0 questionChars=11 historyMessages=1\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldStrictRule=false\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldNotFoundRule=false\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsBoundInstruction=false\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesCount=4\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesRoles=[\"system\",\"user\",\"system\",\"user\"]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] questionChars=11\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_CALL_START] modelId=7 provider=ollama modelCode=fixture\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM    WARN [LlmService] [AI_CALL_FAILED] modelId=7 provider=ollama modelCode=fixture statusCode=0 latencyMs=0\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=6244 contextChars=0 questionChars=11 historyMessages=1\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [answerWithModel] chunks为空，将使用LLM自身知识回答（无RAG上下文）\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation systemChars=6374 contextChars=0 questionChars=14 historyMessages=1\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldStrictRule=false\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldNotFoundRule=false\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsBoundInstruction=false\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesCount=4\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesRoles=[\"system\",\"user\",\"system\",\"user\"]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] questionChars=14\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_CALL_START] modelId=7 provider=anthropic modelCode=fixture\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=68969927-3c48-4781-90f5-429123ce44bc mode=chat provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=68969927-3c48-4781-90f5-429123ce44bc mode=chat provider=anthropic modelCode=fixture stage=response_headers elapsedMs=1 status=200\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=68969927-3c48-4781-90f5-429123ce44bc mode=chat provider=anthropic modelCode=fixture stage=response_body elapsedMs=1\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_CALL_SUCCESS] modelId=7 provider=anthropic modelCode=fixture statusCode=200 latencyMs=1 responseLength=4\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [answerWithModel] chunks为空，将使用LLM自身知识回答（无RAG上下文）\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation systemChars=6374 contextChars=0 questionChars=14 historyMessages=3\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldStrictRule=false\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldNotFoundRule=false\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsBoundInstruction=false\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesCount=6\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesRoles=[\"system\",\"user\",\"assistant\",\"user\",\"system\",\"user\"]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] questionChars=14\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_CALL_START] modelId=7 provider=anthropic modelCode=fixture\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=e5e3a8c9-8a31-4610-b400-9593119442ee mode=chat provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=e5e3a8c9-8a31-4610-b400-9593119442ee mode=chat provider=anthropic modelCode=fixture stage=response_headers elapsedMs=0 status=200\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=e5e3a8c9-8a31-4610-b400-9593119442ee mode=chat provider=anthropic modelCode=fixture stage=response_body elapsedMs=0\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_CALL_SUCCESS] modelId=7 provider=anthropic modelCode=fixture statusCode=200 latencyMs=0 responseLength=4\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=6374 contextChars=0 questionChars=14 historyMessages=1\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=27705d81-0826-4a6a-a3e4-0eeacecea799 mode=stream provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=27705d81-0826-4a6a-a3e4-0eeacecea799 mode=stream provider=anthropic modelCode=fixture stage=response_headers elapsedMs=0 status=200\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=27705d81-0826-4a6a-a3e4-0eeacecea799 mode=stream provider=anthropic modelCode=fixture stage=first_content elapsedMs=0\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=6374 contextChars=0 questionChars=14 historyMessages=3\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=0fd2044a-a910-40de-96e4-b8eabb36fb60 mode=stream provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=0fd2044a-a910-40de-96e4-b8eabb36fb60 mode=stream provider=anthropic modelCode=fixture stage=response_headers elapsedMs=0 status=200\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=0fd2044a-a910-40de-96e4-b8eabb36fb60 mode=stream provider=anthropic modelCode=fixture stage=first_content elapsedMs=0\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [answerWithModel] chunks为空，将使用LLM自身知识回答（无RAG上下文）\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation systemChars=6459 contextChars=0 questionChars=25 historyMessages=3\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldStrictRule=false\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldNotFoundRule=false\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsBoundInstruction=false\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesCount=6\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesRoles=[\"system\",\"user\",\"assistant\",\"user\",\"system\",\"user\"]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] questionChars=25\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_CALL_START] modelId=7 provider=anthropic modelCode=fixture\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=1639ba0f-e22f-4c7b-ac3a-41cdc91ccfd8 mode=chat provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=1639ba0f-e22f-4c7b-ac3a-41cdc91ccfd8 mode=chat provider=anthropic modelCode=fixture stage=response_headers elapsedMs=1 status=200\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=1639ba0f-e22f-4c7b-ac3a-41cdc91ccfd8 mode=chat provider=anthropic modelCode=fixture stage=response_body elapsedMs=1\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_CALL_SUCCESS] modelId=7 provider=anthropic modelCode=fixture statusCode=200 latencyMs=1 responseLength=7\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [answerWithModel] chunks为空，将使用LLM自身知识回答（无RAG上下文）\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=full systemChars=6487 contextChars=0 questionChars=25 historyMessages=3\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldStrictRule=false\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldNotFoundRule=false\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsBoundInstruction=false\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesCount=6\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesRoles=[\"system\",\"user\",\"assistant\",\"user\",\"system\",\"user\"]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] questionChars=25\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_CALL_START] modelId=7 provider=anthropic modelCode=fixture\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=a5ecbc25-5a4c-4cd3-9de1-b9282cb4956f mode=chat provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=a5ecbc25-5a4c-4cd3-9de1-b9282cb4956f mode=chat provider=anthropic modelCode=fixture stage=response_headers elapsedMs=1 status=200\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=a5ecbc25-5a4c-4cd3-9de1-b9282cb4956f mode=chat provider=anthropic modelCode=fixture stage=response_body elapsedMs=1\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_CALL_SUCCESS] modelId=7 provider=anthropic modelCode=fixture statusCode=200 latencyMs=1 responseLength=7\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=6459 contextChars=0 questionChars=25 historyMessages=3\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=98cf998c-3a95-4a84-9513-fb76943effb8 mode=stream provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=98cf998c-3a95-4a84-9513-fb76943effb8 mode=stream provider=anthropic modelCode=fixture stage=response_headers elapsedMs=0 status=200\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=98cf998c-3a95-4a84-9513-fb76943effb8 mode=stream provider=anthropic modelCode=fixture stage=first_content elapsedMs=0\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=full-stream systemChars=6487 contextChars=0 questionChars=25 historyMessages=3\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=467c6d65-3f20-48b3-aac7-a46979bcd6f3 mode=stream provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=467c6d65-3f20-48b3-aac7-a46979bcd6f3 mode=stream provider=anthropic modelCode=fixture stage=response_headers elapsedMs=0 status=200\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=467c6d65-3f20-48b3-aac7-a46979bcd6f3 mode=stream provider=anthropic modelCode=fixture stage=first_content elapsedMs=0\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [answerWithModel] chunks为空，将使用LLM自身知识回答（无RAG上下文）\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation systemChars=6398 contextChars=0 questionChars=32 historyMessages=3\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldStrictRule=false\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldNotFoundRule=false\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsBoundInstruction=false\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesCount=6\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesRoles=[\"system\",\"user\",\"assistant\",\"user\",\"system\",\"user\"]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] questionChars=32\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_CALL_START] modelId=7 provider=anthropic modelCode=fixture\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=2e7269c7-c607-49f5-831b-40e862ccdb7a mode=chat provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=2e7269c7-c607-49f5-831b-40e862ccdb7a mode=chat provider=anthropic modelCode=fixture stage=response_headers elapsedMs=0 status=200\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=2e7269c7-c607-49f5-831b-40e862ccdb7a mode=chat provider=anthropic modelCode=fixture stage=response_body elapsedMs=0\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_CALL_SUCCESS] modelId=7 provider=anthropic modelCode=fixture statusCode=200 latencyMs=0 responseLength=7\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [answerWithModel] chunks为空，将使用LLM自身知识回答（无RAG上下文）\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=full systemChars=6426 contextChars=0 questionChars=32 historyMessages=3\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldStrictRule=false\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldNotFoundRule=false\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsBoundInstruction=false\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesCount=6\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesRoles=[\"system\",\"user\",\"assistant\",\"user\",\"system\",\"user\"]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] questionChars=32\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_CALL_START] modelId=7 provider=anthropic modelCode=fixture\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=be3fa94e-89ad-4800-a376-0ea055d2c023 mode=chat provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=be3fa94e-89ad-4800-a376-0ea055d2c023 mode=chat provider=anthropic modelCode=fixture stage=response_headers elapsedMs=0 status=200\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=be3fa94e-89ad-4800-a376-0ea055d2c023 mode=chat provider=anthropic modelCode=fixture stage=response_body elapsedMs=0\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_CALL_SUCCESS] modelId=7 provider=anthropic modelCode=fixture statusCode=200 latencyMs=0 responseLength=7\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=6398 contextChars=0 questionChars=32 historyMessages=3\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=59aa1c95-1de0-45bb-897e-3f85389b2c86 mode=stream provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=59aa1c95-1de0-45bb-897e-3f85389b2c86 mode=stream provider=anthropic modelCode=fixture stage=response_headers elapsedMs=0 status=200\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=59aa1c95-1de0-45bb-897e-3f85389b2c86 mode=stream provider=anthropic modelCode=fixture stage=first_content elapsedMs=0\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=full-stream systemChars=6426 contextChars=0 questionChars=32 historyMessages=3\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=916c5b4b-7e92-42be-8ea7-4d3b59ef8885 mode=stream provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=916c5b4b-7e92-42be-8ea7-4d3b59ef8885 mode=stream provider=anthropic modelCode=fixture stage=response_headers elapsedMs=0 status=200\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=916c5b4b-7e92-42be-8ea7-4d3b59ef8885 mode=stream provider=anthropic modelCode=fixture stage=first_content elapsedMs=0\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=4\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=17\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=16\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=4\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=11 sourceFiles=[\"fixture.txt\"]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM    WARN [LlmService] [LLM] deepseek env key failed\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=11 sourceFiles=[\"fixture.txt\"]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM    WARN [LlmService] [LLM] DB model fixture failed\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM] No API key available, using synthesized chunk answer\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=11 sourceFiles=[\"fixture.txt\"]\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM    WARN [LlmService] [LLM] DB model fixture failed\n",
  "# [Nest] 25611  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM] No API key available, using synthesized chunk answer\n",
  "# Subtest: plain 教练非流式请求保留可交互题卡协议\n",
  "ok 179 - plain 教练非流式请求保留可交互题卡协议\n",
  "  ---\n",
  "  duration_ms: 2.207958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: material 教练非流式请求保留可交互题卡协议\n",
  "ok 180 - material 教练非流式请求保留可交互题卡协议\n",
  "  ---\n",
  "  duration_ms: 0.209916\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: configured 教练非流式请求保留可交互题卡协议\n",
  "ok 181 - configured 教练非流式请求保留可交互题卡协议\n",
  "  ---\n",
  "  duration_ms: 0.344542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: builtin 教练非流式请求保留可交互题卡协议\n",
  "ok 182 - builtin 教练非流式请求保留可交互题卡协议\n",
  "  ---\n",
  "  duration_ms: 0.108125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: configured-builtin 教练非流式请求保留可交互题卡协议\n",
  "ok 183 - configured-builtin 教练非流式请求保留可交互题卡协议\n",
  "  ---\n",
  "  duration_ms: 0.153708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: plain 教练流式请求保留可交互题卡协议\n",
  "ok 184 - plain 教练流式请求保留可交互题卡协议\n",
  "  ---\n",
  "  duration_ms: 0.445833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: material 教练流式请求保留可交互题卡协议\n",
  "ok 185 - material 教练流式请求保留可交互题卡协议\n",
  "  ---\n",
  "  duration_ms: 0.132792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: configured 教练流式请求保留可交互题卡协议\n",
  "ok 186 - configured 教练流式请求保留可交互题卡协议\n",
  "  ---\n",
  "  duration_ms: 0.138125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: builtin 教练流式请求保留可交互题卡协议\n",
  "ok 187 - builtin 教练流式请求保留可交互题卡协议\n",
  "  ---\n",
  "  duration_ms: 1.432042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: configured-builtin 教练流式请求保留可交互题卡协议\n",
  "ok 188 - configured-builtin 教练流式请求保留可交互题卡协议\n",
  "  ---\n",
  "  duration_ms: 0.371875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: first-image 普通实际请求每轮保留核验提醒与原始历史\n",
  "ok 189 - first-image 普通实际请求每轮保留核验提醒与原始历史\n",
  "  ---\n",
  "  duration_ms: 0.550167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: first-empty 普通实际请求每轮保留核验提醒与原始历史\n",
  "ok 190 - first-empty 普通实际请求每轮保留核验提醒与原始历史\n",
  "  ---\n",
  "  duration_ms: 0.113333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: follow-up 普通实际请求每轮保留核验提醒与原始历史\n",
  "ok 191 - follow-up 普通实际请求每轮保留核验提醒与原始历史\n",
  "  ---\n",
  "  duration_ms: 0.105875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: non-coach 普通实际请求每轮保留核验提醒与原始历史\n",
  "ok 192 - non-coach 普通实际请求每轮保留核验提醒与原始历史\n",
  "  ---\n",
  "  duration_ms: 0.080625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: first-image 流式实际请求每轮保留核验提醒与原始历史\n",
  "ok 193 - first-image 流式实际请求每轮保留核验提醒与原始历史\n",
  "  ---\n",
  "  duration_ms: 0.055708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: first-empty 流式实际请求每轮保留核验提醒与原始历史\n",
  "ok 194 - first-empty 流式实际请求每轮保留核验提醒与原始历史\n",
  "  ---\n",
  "  duration_ms: 0.088292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: follow-up 流式实际请求每轮保留核验提醒与原始历史\n",
  "ok 195 - follow-up 流式实际请求每轮保留核验提醒与原始历史\n",
  "  ---\n",
  "  duration_ms: 0.165167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: non-coach 流式实际请求每轮保留核验提醒与原始历史\n",
  "ok 196 - non-coach 流式实际请求每轮保留核验提醒与原始历史\n",
  "  ---\n",
  "  duration_ms: 0.096958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 首张题图普通直连适配器收到末尾核验提醒\n",
  "ok 197 - 首张题图普通直连适配器收到末尾核验提醒\n",
  "  ---\n",
  "  duration_ms: 0.735708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 首张题图流式直连适配器收到末尾核验提醒\n",
  "ok 198 - 首张题图流式直连适配器收到末尾核验提醒\n",
  "  ---\n",
  "  duration_ms: 0.281834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Anthropic最终正文普通首次题图保留全部系统规则\n",
  "ok 199 - Anthropic最终正文普通首次题图保留全部系统规则\n",
  "  ---\n",
  "  duration_ms: 2.230416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Anthropic最终正文普通后续保留全部系统规则\n",
  "ok 200 - Anthropic最终正文普通后续保留全部系统规则\n",
  "  ---\n",
  "  duration_ms: 0.479917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Anthropic最终正文流式首次题图保留全部系统规则\n",
  "ok 201 - Anthropic最终正文流式首次题图保留全部系统规则\n",
  "  ---\n",
  "  duration_ms: 2.641333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Anthropic最终正文流式后续保留全部系统规则\n",
  "ok 202 - Anthropic最终正文流式后续保留全部系统规则\n",
  "  ---\n",
  "  duration_ms: 0.416917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通教练非流式完整请求的证据限制优先于诱导教学指令\n",
  "ok 203 - 普通教练非流式完整请求的证据限制优先于诱导教学指令\n",
  "  ---\n",
  "  duration_ms: 1.021084\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练非流式完整请求的证据限制优先于诱导教学指令\n",
  "ok 204 - 配置教练非流式完整请求的证据限制优先于诱导教学指令\n",
  "  ---\n",
  "  duration_ms: 0.784083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通教练流式完整请求的证据限制优先于诱导教学指令\n",
  "ok 205 - 普通教练流式完整请求的证据限制优先于诱导教学指令\n",
  "  ---\n",
  "  duration_ms: 0.583084\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练流式完整请求的证据限制优先于诱导教学指令\n",
  "ok 206 - 配置教练流式完整请求的证据限制优先于诱导教学指令\n",
  "  ---\n",
  "  duration_ms: 0.457542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通教练非流式答案请求优先与题卡介绍一致性传入Anthropic最终正文\n",
  "ok 207 - 普通教练非流式答案请求优先与题卡介绍一致性传入Anthropic最终正文\n",
  "  ---\n",
  "  duration_ms: 0.695625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练非流式答案请求优先与题卡介绍一致性传入Anthropic最终正文\n",
  "ok 208 - 配置教练非流式答案请求优先与题卡介绍一致性传入Anthropic最终正文\n",
  "  ---\n",
  "  duration_ms: 0.449334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通教练流式答案请求优先与题卡介绍一致性传入Anthropic最终正文\n",
  "ok 209 - 普通教练流式答案请求优先与题卡介绍一致性传入Anthropic最终正文\n",
  "  ---\n",
  "  duration_ms: 0.557542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练流式答案请求优先与题卡介绍一致性传入Anthropic最终正文\n",
  "ok 210 - 配置教练流式答案请求优先与题卡介绍一致性传入Anthropic最终正文\n",
  "  ---\n",
  "  duration_ms: 0.314709\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 非教练文本含协议标签时不启用题卡提醒（false）\n",
  "ok 211 - 非教练文本含协议标签时不启用题卡提醒（false）\n",
  "  ---\n",
  "  duration_ms: 0.188084\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 非教练文本含协议标签时不启用题卡提醒（true）\n",
  "ok 212 - 非教练文本含协议标签时不启用题卡提醒（true）\n",
  "  ---\n",
  "  duration_ms: 0.056958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 历史猜测不能在本轮核验中冒充学生过程（false）\n",
  "ok 213 - 历史猜测不能在本轮核验中冒充学生过程（false）\n",
  "  ---\n",
  "  duration_ms: 0.1995\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 历史猜测不能在本轮核验中冒充学生过程（true）\n",
  "ok 214 - 历史猜测不能在本轮核验中冒充学生过程（true）\n",
  "  ---\n",
  "  duration_ms: 0.064083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 平台答错策略不评价学生未展示的思路或猜测偏差（false）\n",
  "ok 215 - 平台答错策略不评价学生未展示的思路或猜测偏差（false）\n",
  "  ---\n",
  "  duration_ms: 0.174625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 平台答错策略不评价学生未展示的思路或猜测偏差（true）\n",
  "ok 216 - 平台答错策略不评价学生未展示的思路或猜测偏差（true）\n",
  "  ---\n",
  "  duration_ms: 0.170375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 模型实际请求保留完整已核对题目上下文（false）\n",
  "ok 217 - 模型实际请求保留完整已核对题目上下文（false）\n",
  "  ---\n",
  "  duration_ms: 0.152083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 模型实际请求保留完整已核对题目上下文（true）\n",
  "ok 218 - 模型实际请求保留完整已核对题目上下文（true）\n",
  "  ---\n",
  "  duration_ms: 0.063208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 默认env模型保留题面与题卡提醒\n",
  "ok 219 - 默认env模型保留题面与题卡提醒\n",
  "  ---\n",
  "  duration_ms: 29.316041\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 默认db模型保留题面与题卡提醒\n",
  "ok 220 - 默认db模型保留题面与题卡提醒\n",
  "  ---\n",
  "  duration_ms: 0.195375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 25619  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=4 sourceFiles=[\"鲁教版七年级上册.pdf\"]\n",
  "# [Nest] 25619  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=student-coach\n",
  "# [Nest] 25619  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=student-coach latencyMs=0 responseLength=17\n",
  "# [Nest] 25619  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=5 sourceFiles=[\"教材.pdf\"]\n",
  "# [Nest] 25619  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=configured-coach\n",
  "# [Nest] 25619  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=configured-coach latencyMs=0 responseLength=14\n",
  "# [Nest] 25619  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25619  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=plain-chat\n",
  "# [Nest] 25619  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=plain-chat latencyMs=0 responseLength=21\n",
  "# [Nest] 25619  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]\n",
  "# [Nest] 25619  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=7 sourceFiles=[\"鲁教版数学.pdf\"]\n",
  "# [Nest] 25619  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=full-stream systemChars=9182 contextChars=28 questionChars=13 historyMessages=0\n",
  "# [Nest] 25619  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=fb4f1342-c49d-4466-aa73-0fdb28561299 mode=stream provider=ollama modelCode=test-model stage=request_sent elapsedMs=0\n",
  "# [Nest] 25619  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=fb4f1342-c49d-4466-aa73-0fdb28561299 mode=stream provider=ollama modelCode=test-model stage=response_headers elapsedMs=1 status=200\n",
  "# [Nest] 25619  - 10/07/2026, 10:42:43 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=fb4f1342-c49d-4466-aa73-0fdb28561299 mode=stream provider=ollama modelCode=test-model stage=first_content elapsedMs=1\n",
  "# Subtest: AI 学习教练通过独立系统提示词驱动选择题和填空题\n",
  "ok 221 - AI 学习教练通过独立系统提示词驱动选择题和填空题\n",
  "  ---\n",
  "  duration_ms: 1.330208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 已发布的可编辑教练指令会带着当前学科和年级进入模型\n",
  "ok 222 - 已发布的可编辑教练指令会带着当前学科和年级进入模型\n",
  "  ---\n",
  "  duration_ms: 0.187041\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 未选择教材的普通对话不携带系统提示词或教材资料\n",
  "ok 223 - 未选择教材的普通对话不携带系统提示词或教材资料\n",
  "  ---\n",
  "  duration_ms: 0.528083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 未选择教材的流式普通对话同样不携带系统提示词\n",
  "ok 224 - 未选择教材的流式普通对话同样不携带系统提示词\n",
  "  ---\n",
  "  duration_ms: 0.254625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 学生端直连流式模型实际收到完整 AI 学习教练提示词\n",
  "ok 225 - 学生端直连流式模型实际收到完整 AI 学习教练提示词\n",
  "  ---\n",
  "  duration_ms: 4.141916\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: desktop resumes existing partially collected candidates without reuploading their page\n",
  "ok 226 - desktop resumes existing partially collected candidates without reuploading their page # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.339709\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: collected photo session opens from the actual notebook and keeps its existing transcript\n",
  "ok 227 - collected photo session opens from the actual notebook and keeps its existing transcript # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.389708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo four-step private state, concurrent start/edit, attachments and linked legacy refresh\n",
  "ok 228 - photo four-step private state, concurrent start/edit, attachments and linked legacy refresh # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.293417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 25728  - 10/07/2026, 10:42:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"dfa8962b-f087-4b37-ae64-de0ccc0d0866\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"deepseek-flash\",\"elapsedMs\":0}\n",
  "# [Nest] 25728  - 10/07/2026, 10:42:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"dfa8962b-f087-4b37-ae64-de0ccc0d0866\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"deepseek-flash\",\"firstContentMs\":0,\"elapsedMs\":1,\"outcome\":\"incomplete_stream\"}\n",
  "# [Nest] 25728  - 10/07/2026, 10:42:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"f83ee2f3-f198-429f-8988-45ab5c53f523\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"deepseek-flash\",\"elapsedMs\":0}\n",
  "# [Nest] 25728  - 10/07/2026, 10:42:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"f83ee2f3-f198-429f-8988-45ab5c53f523\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"deepseek-flash\",\"firstContentMs\":0,\"elapsedMs\":1,\"outcome\":\"success\"}\n",
  "# [Nest] 25728  - 10/07/2026, 10:42:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"480e025a-1d45-4332-a665-61bdc4deb309\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"deepseek-flash\",\"elapsedMs\":1}\n",
  "# [Nest] 25728  - 10/07/2026, 10:42:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"480e025a-1d45-4332-a665-61bdc4deb309\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"deepseek-flash\",\"firstContentMs\":1,\"elapsedMs\":1,\"outcome\":\"incomplete_stream\"}\n",
  "# [Nest] 25728  - 10/07/2026, 10:42:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"3b6d6fc9-ff7d-4ffa-9d8d-112960b4ba6f\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"deepseek-flash\",\"elapsedMs\":0}\n",
  "# [Nest] 25728  - 10/07/2026, 10:42:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"3b6d6fc9-ff7d-4ffa-9d8d-112960b4ba6f\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"deepseek-flash\",\"firstContentMs\":0,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 25728  - 10/07/2026, 10:42:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"987e6ab3-89ed-4754-94f2-ea8ade369b07\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"glm-5.3-flash\",\"elapsedMs\":0}\n",
  "# [Nest] 25728  - 10/07/2026, 10:42:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"987e6ab3-89ed-4754-94f2-ea8ade369b07\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"glm-5.3-flash\",\"firstContentMs\":0,\"elapsedMs\":0,\"outcome\":\"incomplete_stream\"}\n",
  "# [Nest] 25728  - 10/07/2026, 10:42:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"e875ad7d-efb5-497d-8ccd-d98af84ab19b\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"glm-5.3-flash\",\"elapsedMs\":0}\n",
  "# [Nest] 25728  - 10/07/2026, 10:42:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"e875ad7d-efb5-497d-8ccd-d98af84ab19b\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"glm-5.3-flash\",\"firstContentMs\":0,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 25728  - 10/07/2026, 10:42:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"a9fdc292-7f08-4f5a-87b5-a8229e2ecff2\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"glm-5.3-flash\",\"elapsedMs\":0}\n",
  "# [Nest] 25728  - 10/07/2026, 10:42:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"a9fdc292-7f08-4f5a-87b5-a8229e2ecff2\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"glm-5.3-flash\",\"firstContentMs\":0,\"elapsedMs\":0,\"outcome\":\"incomplete_stream\"}\n",
  "# [Nest] 25728  - 10/07/2026, 10:42:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"03a1f150-9beb-4ea7-8b02-ed71a056364c\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"glm-5.3-flash\",\"elapsedMs\":0}\n",
  "# [Nest] 25728  - 10/07/2026, 10:42:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"03a1f150-9beb-4ea7-8b02-ed71a056364c\",\"attempt\":1,\"modelId\":9,\"modelCode\":\"glm-5.3-flash\",\"firstContentMs\":0,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# Subtest: 同一四步规则适用于错题及独立拍题：阶段提示、消息、两道独立正确停止和反思一致\n",
  "ok 229 - 同一四步规则适用于错题及独立拍题：阶段提示、消息、两道独立正确停止和反思一致\n",
  "  ---\n",
  "  duration_ms: 4.3695\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 先收录的拍题从旧错题入口继续时图文、地图、练习、流均拒绝非官方模型\n",
  "ok 230 - 先收录的拍题从旧错题入口继续时图文、地图、练习、流均拒绝非官方模型\n",
  "  ---\n",
  "  duration_ms: 25.816042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 独立会话保留原校验、请求重放和取消重试规则\n",
  "ok 231 - 独立会话保留原校验、请求重放和取消重试规则\n",
  "  ---\n",
  "  duration_ms: 1.101042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 复核后旧版讲解的转义换行也不能残留为当前模型上下文，历史只在本人history中可见\n",
  "ok 232 - 复核后旧版讲解的转义换行也不能残留为当前模型上下文，历史只在本人history中可见\n",
  "  ---\n",
  "  duration_ms: 0.386583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 地图流取消不落库，同请求上下文可重新生成\n",
  "ok 233 - 地图流取消不落库，同请求上下文可重新生成\n",
  "  ---\n",
  "  duration_ms: 0.358625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 每条拍题教学模型入口拒绝非官方地址和网关；修复也使用已核验快照\n",
  "ok 234 - 每条拍题教学模型入口拒绝非官方地址和网关；修复也使用已核验快照\n",
  "  ---\n",
  "  duration_ms: 3.457792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: deepseek 拍题chat流缺结束标记不保存，原请求可重试完整回复\n",
  "ok 235 - deepseek 拍题chat流缺结束标记不保存，原请求可重试完整回复\n",
  "  ---\n",
  "  duration_ms: 9.106459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: deepseek 先收录拍题chat流缺结束标记不保存，原请求可重试完整回复\n",
  "ok 236 - deepseek 先收录拍题chat流缺结束标记不保存，原请求可重试完整回复\n",
  "  ---\n",
  "  duration_ms: 1.782416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: deepseek 拍题map流缺结束标记不保存，原请求可重试完整回复\n",
  "ok 237 - deepseek 拍题map流缺结束标记不保存，原请求可重试完整回复\n",
  "  ---\n",
  "  duration_ms: 1.985041\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: deepseek 先收录拍题map流缺结束标记不保存，原请求可重试完整回复\n",
  "ok 238 - deepseek 先收录拍题map流缺结束标记不保存，原请求可重试完整回复\n",
  "  ---\n",
  "  duration_ms: 1.501417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: zhipu 拍题chat流缺结束标记不保存，原请求可重试完整回复\n",
  "ok 239 - zhipu 拍题chat流缺结束标记不保存，原请求可重试完整回复\n",
  "  ---\n",
  "  duration_ms: 0.868709\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: zhipu 先收录拍题chat流缺结束标记不保存，原请求可重试完整回复\n",
  "ok 240 - zhipu 先收录拍题chat流缺结束标记不保存，原请求可重试完整回复\n",
  "  ---\n",
  "  duration_ms: 0.572208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: zhipu 拍题map流缺结束标记不保存，原请求可重试完整回复\n",
  "ok 241 - zhipu 拍题map流缺结束标记不保存，原请求可重试完整回复\n",
  "  ---\n",
  "  duration_ms: 1.055625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: zhipu 先收录拍题map流缺结束标记不保存，原请求可重试完整回复\n",
  "ok 242 - zhipu 先收录拍题map流缺结束标记不保存，原请求可重试完整回复\n",
  "  ---\n",
  "  duration_ms: 0.910833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: recognized crop handoff saves the corrected question for the existing four-step learning screen\n",
  "ok 243 - recognized crop handoff saves the corrected question for the existing four-step learning screen # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.323209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"090dd030-1201-4f48-a17e-bc54d1165929\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"a6119d7a-57f9-4ff1-ab18-7a39bc644f8f\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":2,\"outcome\":\"success\"}\n",
  "# Subtest: V2 intake uses Flash twice and supplies only source facts to independent calculation\n",
  "ok 244 - V2 intake uses Flash twice and supplies only source facts to independent calculation\n",
  "  ---\n",
  "  duration_ms: 4.20775\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"62e03a3f-fedc-4212-baa6-3a98edebf974\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_page_intake\",\"traceId\":\"6a8ca528-4154-4f60-a41f-0acf5551f3f1\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":1,\"outcome\":\"success\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"f8e10479-49aa-4bd0-8803-94f31197b70f\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"36bdc7e7-de31-4031-8deb-309ae4586f0a\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"113048e4-4b2e-4276-9c2e-755290f2f98b\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"8af1a84b-e60b-454f-bbfb-5c86bfd2874a\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"6d848692-aa80-4f3d-b1c3-1ee49228bb6a\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"81175884-355c-4f93-b84e-a46c4a1e790b\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"2ba5786f-c054-4224-afdd-ad9a1147cc8f\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"f5fd30e8-a70e-446d-bed1-70e11d67a6d0\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"gateway_or_internal_failure\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"a879dbaf-2d8e-4d48-a06d-7a655d357f83\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"c831778a-1303-4e41-89cb-fc1c94b5a976\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"1299a19d-986e-4370-a17e-68a6ca1c6880\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"c3f45219-ebca-4d0b-8b72-4d23886cc4ec\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"e1c2aa0b-b74a-415d-bb29-65d70bfd7d2a\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"0ce5b2ec-0976-4de3-90f0-1bedfab0c6e9\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"c8dcfff3-1905-4f41-9655-76c51d201a1f\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"4eb8b0f0-6529-4d01-9974-2d11b014adb5\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"33880407-671d-4956-9ef4-274d86555d64\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"89136012-6483-41f2-ba7f-c19ccd97c95a\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"5fe8ba8b-43da-4a43-b60a-6e611385945b\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"1c68975d-ffda-4af4-b95d-90b7ea540302\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"6ca59763-b272-4fca-bdf8-ff40edade7a2\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"932190b3-330f-4e66-a0f1-a090a2f28f8f\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"ca0f5087-c643-40f8-9797-5868751156fb\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"ba78d957-dc37-4d02-a0fe-5e865ec573e0\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"bba53240-e938-4454-a8e9-cf9840dfc590\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"gateway_or_internal_failure\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"d507d8ec-e03c-49b1-9df4-e039088acd85\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"gateway_or_internal_failure\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"28dd014d-ef70-45a0-972e-1540d7e654e8\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"11b1edc6-503d-4b7d-984c-a87d4c848231\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"e46a25cf-115f-4273-8850-840efddfd9b6\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"c73aef53-ac9d-44bf-a443-90631274571d\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"fe5755a6-faf0-488e-967d-e6897e17caed\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"aa7fe600-c866-4712-878f-96432c7b45c9\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"23ff85ab-c989-4571-8d4a-578d6f3f09a7\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"d756a1b6-b792-4cee-b4d2-dcefd8c01852\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"abd554ea-7e9a-4ac6-aa07-b026023a2b40\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"62dcb780-1877-4f81-a7bc-2ec95e0dc13f\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"2e064e93-5918-4997-b499-a4b9783c3659\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"ace20b5d-173a-4015-b253-d0e437aeeb46\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"94598e9a-5818-4b00-a7fb-76596e6769c8\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"c0aa370c-2a18-410e-a5ad-da7cb9e9655f\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"f37c35dc-e42b-4ea3-a4dc-82378a42b098\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"a07fb2fd-9354-4ca9-9509-03f9279f7bff\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"700c5951-1add-4caa-b501-60de415761af\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26218  - 10/07/2026, 10:42:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"ad704411-d5a9-4370-beb7-a78fa54c7fb2\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# Subtest: single full-page V2 path waits for independent reference before returning its card\n",
  "ok 245 - single full-page V2 path waits for independent reference before returning its card\n",
  "  ---\n",
  "  duration_ms: 6.77825\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: legacy recognition and subsequent edited-card review retain their original model\n",
  "ok 246 - legacy recognition and subsequent edited-card review retain their original model\n",
  "  ---\n",
  "  duration_ms: 0.840417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: V2 intake preserves original protocol when Flash is absent or inactive\n",
  "ok 247 - V2 intake preserves original protocol when Flash is absent or inactive\n",
  "  ---\n",
  "  duration_ms: 0.405792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: an unapproved Flash destination is rejected before source dispatch\n",
  "ok 248 - an unapproved Flash destination is rejected before source dispatch\n",
  "  ---\n",
  "  duration_ms: 0.329\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: V2 does not bypass an enabled gateway destination restriction\n",
  "ok 249 - V2 does not bypass an enabled gateway destination restriction\n",
  "  ---\n",
  "  duration_ms: 0.173709\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: incomplete source keeps its evidence and cannot carry hallucinated references\n",
  "ok 250 - incomplete source keeps its evidence and cannot carry hallucinated references\n",
  "  ---\n",
  "  duration_ms: 0.276625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: unsolvable independent calculation returns review evidence with source preserved\n",
  "ok 251 - unsolvable independent calculation returns review evidence with source preserved\n",
  "  ---\n",
  "  duration_ms: 0.178791\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: aborting after transcription prevents independent dispatch\n",
  "ok 252 - aborting after transcription prevents independent dispatch\n",
  "  ---\n",
  "  duration_ms: 0.4045\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: independent malformed, missing-field, control-character and network responses fail without retry\n",
  "ok 253 - independent malformed, missing-field, control-character and network responses fail without retry\n",
  "  ---\n",
  "  duration_ms: 1.752958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: independent choice labels must belong to the source options\n",
  "ok 254 - independent choice labels must belong to the source options\n",
  "  ---\n",
  "  duration_ms: 0.272917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: independent reference preserves ordinary newlines\n",
  "ok 255 - independent reference preserves ordinary newlines\n",
  "  ---\n",
  "  duration_ms: 0.14275\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: verified intake delimits complete bare cases without changing the source sent for calculation\n",
  "ok 256 - verified intake delimits complete bare cases without changing the source sent for calculation\n",
  "  ---\n",
  "  duration_ms: 0.132\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: verified intake leaves explicit math, code, nested and incomplete cases unchanged\n",
  "ok 257 - verified intake leaves explicit math, code, nested and incomplete cases unchanged\n",
  "  ---\n",
  "  duration_ms: 0.329959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: manual candidate preserves ordered material from owned pages\n",
  "ok 258 - manual candidate preserves ordered material from owned pages\n",
  "  ---\n",
  "  duration_ms: 0.892375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: manual candidate endpoint forwards caller identity and revision\n",
  "ok 259 - manual candidate endpoint forwards caller identity and revision\n",
  "  ---\n",
  "  duration_ms: 0.161667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: manual candidate creation checks owned pages and batch revision before persistence\n",
  "ok 260 - manual candidate creation checks owned pages and batch revision before persistence\n",
  "  ---\n",
  "  duration_ms: 0.854041\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 26875  - 10/07/2026, 10:42:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_locate\",\"traceId\":\"f2315f34-fa60-4472-81a3-ebbd7d508314\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":3,\"outcome\":\"success\"}\n",
  "# [Nest] 26875  - 10/07/2026, 10:42:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_locate\",\"traceId\":\"02f70f0a-e572-4d06-9a8f-7145c55fb08e\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26875  - 10/07/2026, 10:42:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_locate\",\"traceId\":\"279e289b-6af6-4b12-96af-3c474570f78c\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26875  - 10/07/2026, 10:42:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_locate\",\"traceId\":\"2c04f457-2641-47cb-9438-f6eedd35b5dd\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26875  - 10/07/2026, 10:42:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_locate\",\"traceId\":\"a0525709-639a-4fb3-bf76-8a5f883cfd45\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26875  - 10/07/2026, 10:42:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_locate\",\"traceId\":\"66e6a528-bb85-49ce-86b5-8f6c86ae427f\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# Subtest: photo location sends synthetic image only to approved official endpoints\n",
  "ok 261 - photo location sends synthetic image only to approved official endpoints\n",
  "  ---\n",
  "  duration_ms: 49.759541\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 26875  - 10/07/2026, 10:42:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"a7b7283e-1ccc-46d4-b27b-9b64b6d7e950\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# Subtest: photo location rejects an unapproved gateway before any image dispatch\n",
  "ok 262 - photo location rejects an unapproved gateway before any image dispatch\n",
  "  ---\n",
  "  duration_ms: 1.560333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo edited-card review dispatches with the checked official model snapshot\n",
  "ok 263 - photo edited-card review dispatches with the checked official model snapshot\n",
  "  ---\n",
  "  duration_ms: 0.953042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo recognition uses one complete card protocol with evidence in the dispatched example\n",
  "ok 264 - photo recognition uses one complete card protocol with evidence in the dispatched example\n",
  "  ---\n",
  "  duration_ms: 0.632667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 26875  - 10/07/2026, 10:42:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_page_intake\",\"traceId\":\"17847079-bbcf-4aa1-84ba-e98524f32c9a\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26875  - 10/07/2026, 10:42:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_page_intake\",\"traceId\":\"a855bc22-10a0-4552-b348-fb44ccf4f170\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26875  - 10/07/2026, 10:42:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_page_intake\",\"traceId\":\"5ddd8c4f-6a2a-464e-a8c7-7a7e07d6fcf9\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26875  - 10/07/2026, 10:42:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_page_intake\",\"traceId\":\"2cffa971-b3d5-4b4d-a01b-5e8990d82f5f\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# Subtest: page intake recognizes a confirmed single question in one official model call with the whole image\n",
  "ok 265 - page intake recognizes a confirmed single question in one official model call with the whole image\n",
  "  ---\n",
  "  duration_ms: 6.087\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 26875  - 10/07/2026, 10:42:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_page_intake\",\"traceId\":\"ee177f5c-debe-4aaa-914e-2fd67ac2e707\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26875  - 10/07/2026, 10:42:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_page_intake\",\"traceId\":\"29521be6-a945-4319-9e1d-2f0b01cef85c\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26875  - 10/07/2026, 10:42:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_page_intake\",\"traceId\":\"333303ba-fcb5-4d9c-9eb6-3b49441f133c\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26875  - 10/07/2026, 10:42:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"605635a1-5b00-4fa0-a0a2-929c8df0cd57\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26875  - 10/07/2026, 10:42:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"361e3c6e-fe4d-4789-a0d8-14ded32efc45\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26875  - 10/07/2026, 10:42:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"465c8db2-63ef-4bff-b4be-3a2e663340da\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26875  - 10/07/2026, 10:42:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"93764266-301d-4df6-9a3e-a32a2cd20075\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26875  - 10/07/2026, 10:42:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"44df62c8-d64f-4584-bc17-32447984b579\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 26875  - 10/07/2026, 10:42:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"75e4f7f8-b768-4329-881a-33c12c7464f7\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26875  - 10/07/2026, 10:42:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"b73ebae9-6ccb-4f4d-8d76-a10247fd70ac\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26875  - 10/07/2026, 10:42:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"6cd0527b-9524-4499-b764-6105df34fa2e\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26875  - 10/07/2026, 10:42:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"178eb46f-4385-4dcf-b32e-6dba75fa6493\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 26875  - 10/07/2026, 10:42:55 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"1ebce216-7e7f-4d18-98a8-a8c3c2a5db8b\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# Subtest: page intake returns multiple regions without inventing a single card or another model call\n",
  "ok 266 - page intake returns multiple regions without inventing a single card or another model call\n",
  "  ---\n",
  "  duration_ms: 5.076375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo recognition root JSON preserves the evidence gate without a model retry\n",
  "ok 267 - photo recognition root JSON preserves the evidence gate without a model retry\n",
  "  ---\n",
  "  duration_ms: 0.448709\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo recognition fenced JSON preserves the evidence gate without a model retry\n",
  "ok 268 - photo recognition fenced JSON preserves the evidence gate without a model retry\n",
  "  ---\n",
  "  duration_ms: 0.3405\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo recognition missing evidence preserves the evidence gate without a model retry\n",
  "ok 269 - photo recognition missing evidence preserves the evidence gate without a model retry\n",
  "  ---\n",
  "  duration_ms: 0.233333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo recognition malformed evidence preserves the evidence gate without a model retry\n",
  "ok 270 - photo recognition malformed evidence preserves the evidence gate without a model retry\n",
  "  ---\n",
  "  duration_ms: 0.113083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo recognition split card and evidence preserves the evidence gate without a model retry\n",
  "ok 271 - photo recognition split card and evidence preserves the evidence gate without a model retry\n",
  "  ---\n",
  "  duration_ms: 0.17575\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo cards reject persisted control characters instead of corrupting math or failing at PostgreSQL\n",
  "ok 272 - photo cards reject persisted control characters instead of corrupting math or failing at PostgreSQL\n",
  "  ---\n",
  "  duration_ms: 0.356667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: source commits and returns while reference owns original budget; next source waits and revisions remain untouched\n",
  "ok 273 - source commits and returns while reference owns original budget; next source waits and revisions remain untouched\n",
  "  ---\n",
  "  duration_ms: 108.125833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: concurrent source HTTP requests reject before a reference is committed\n",
  "ok 274 - concurrent source HTTP requests reject before a reference is committed\n",
  "  ---\n",
  "  duration_ms: 1.118083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: two recovery owners submit once; an expired old lease cannot overwrite its replacement\n",
  "ok 275 - two recovery owners submit once; an expired old lease cannot overwrite its replacement\n",
  "  ---\n",
  "  duration_ms: 79.069917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: shutdown aborts provider and leaves the same pending source and deadline for restart\n",
  "ok 276 - shutdown aborts provider and leaves the same pending source and deadline for restart\n",
  "  ---\n",
  "  duration_ms: 78.276542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: cancel rolled back with an edit leaves valid work alive; committed cancellation rejects its late result\n",
  "ok 277 - cancel rolled back with an edit leaves valid work alive; committed cancellation rejects its late result\n",
  "  ---\n",
  "  duration_ms: 2.058292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: recovery beyond the original deadline performs no request and keeps ten-minute admission start\n",
  "ok 278 - recovery beyond the original deadline performs no request and keeps ten-minute admission start\n",
  "  ---\n",
  "  duration_ms: 1.254292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: unsolvable is a reference failure and leaves complete source evidence unchanged\n",
  "ok 279 - unsolvable is a reference failure and leaves complete source evidence unchanged\n",
  "  ---\n",
  "  duration_ms: 1.120042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: source changes or changed protocol reject binding; learner answer and selection do not\n",
  "ok 280 - source changes or changed protocol reject binding; learner answer and selection do not\n",
  "  ---\n",
  "  duration_ms: 76.1675\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: incomplete source cannot stage and stale terminal cleanup cannot release a successor budget\n",
  "ok 281 - incomplete source cannot stage and stale terminal cleanup cannot release a successor budget\n",
  "  ---\n",
  "  duration_ms: 0.756583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: synchronous replacement retires only cancelled tasks with fully saved new card and released budget\n",
  "ok 282 - synchronous replacement retires only cancelled tasks with fully saved new card and released budget\n",
  "  ---\n",
  "  duration_ms: 0.976916\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: persisted JSON object key order does not change the reference fingerprint\n",
  "ok 283 - persisted JSON object key order does not change the reference fingerprint\n",
  "  ---\n",
  "  duration_ms: 76.918958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: rectangle validation keeps normalized pixel boundaries exact\n",
  "ok 284 - rectangle validation keeps normalized pixel boundaries exact\n",
  "  ---\n",
  "  duration_ms: 0.777541\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: location validates the entire result before yielding ordered material\n",
  "ok 285 - location validates the entire result before yielding ordered material\n",
  "  ---\n",
  "  duration_ms: 0.242375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: explicit thousandth coordinates map deterministically into natural pixels\n",
  "ok 286 - explicit thousandth coordinates map deterministically into natural pixels\n",
  "  ---\n",
  "  duration_ms: 0.095917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: crop keeps ordered material and question pixels from two normalized pages\n",
  "ok 287 - crop keeps ordered material and question pixels from two normalized pages\n",
  "  ---\n",
  "  duration_ms: 11.243458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: crop preserves a synthetic geometry diagram and both dimension labels before its cross-page question\n",
  "ok 288 - crop preserves a synthetic geometry diagram and both dimension labels before its cross-page question\n",
  "  ---\n",
  "  duration_ms: 136.131\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: crop preserves a synthetic bar chart and all numeric labels before its cross-page question\n",
  "ok 289 - crop preserves a synthetic bar chart and all numeric labels before its cross-page question\n",
  "  ---\n",
  "  duration_ms: 104.17125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: V2 cropped recognition without Flash retains compact multiple-choice answer normalization\n",
  "ok 290 - V2 cropped recognition without Flash retains compact multiple-choice answer normalization\n",
  "  ---\n",
  "  duration_ms: 7.280417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: V2 teaching rejects a verified ready card with an answer but no analysis\n",
  "ok 291 - V2 teaching rejects a verified ready card with an answer but no analysis\n",
  "  ---\n",
  "  duration_ms: 0.996417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: V1 teaching retains its existing answer-only card compatibility\n",
  "ok 292 - V1 teaching retains its existing answer-only card compatibility\n",
  "  ---\n",
  "  duration_ms: 0.711458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: durable source-first services preserve PostgreSQL state, ownership and concurrent commands\n",
  "ok 293 - durable source-first services preserve PostgreSQL state, ownership and concurrent commands # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.34175\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 28932  - 10/07/2026, 10:43:01 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"b1bd24ea-44ff-4e74-bb38-3024aad0bd31\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":1,\"outcome\":\"success\"}\n",
  "# [Nest] 28932  - 10/07/2026, 10:43:01 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"57532695-100e-4332-9269-0840101f10da\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# Subtest: source returns after one call and persists raw cases separately from rendered cases\n",
  "ok 294 - source returns after one call and persists raw cases separately from rendered cases\n",
  "  ---\n",
  "  duration_ms: 3.819416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 28932  - 10/07/2026, 10:43:01 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_page_intake\",\"traceId\":\"175fe427-9fed-482f-b46a-a5119b08cb12\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 28932  - 10/07/2026, 10:43:01 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_page_intake\",\"traceId\":\"a0841448-57b6-41fc-88ac-f2ea75be8a66\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 28932  - 10/07/2026, 10:43:01 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"78674b70-e6ce-478b-9b93-7db96cd1bf10\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 28932  - 10/07/2026, 10:43:01 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"3417c172-5718-4d49-af39-8f5db5522b8f\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 28932  - 10/07/2026, 10:43:01 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"83e60728-1562-4768-a296-742a09116fef\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 28932  - 10/07/2026, 10:43:01 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"70b1229f-2a63-4052-b640-d1febca45639\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 28932  - 10/07/2026, 10:43:01 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"5f443a21-b3e3-45f2-90d6-2ee18aeeeeaa\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 28932  - 10/07/2026, 10:43:01 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"f6831d42-1924-47d8-8bdc-160cd773e4ef\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 28932  - 10/07/2026, 10:43:01 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"0bb68244-6c5e-4096-8b3c-0a4e585c0562\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 28932  - 10/07/2026, 10:43:01 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"fe22c9ef-9578-4991-81cc-1cb8bc0244e5\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 28932  - 10/07/2026, 10:43:01 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"ca488623-7f40-4c54-8a33-d7da78a933ce\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 28932  - 10/07/2026, 10:43:01 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"baf52dbd-fd62-4fc4-8f6a-0aba96104a48\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 28932  - 10/07/2026, 10:43:01 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"c53cab3a-41e3-459b-bc60-a47be7008de5\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 28932  - 10/07/2026, 10:43:01 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"be7468ad-1f65-4e96-934e-bd5222e044a1\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 28932  - 10/07/2026, 10:43:01 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"bbb7ece1-7714-4649-9403-9d2d2ab9ccd7\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 28932  - 10/07/2026, 10:43:01 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"591a83fb-1d5f-4b2e-8a47-97cfecefe1dc\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 28932  - 10/07/2026, 10:43:01 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"39117211-f361-4be6-9a5f-fb881bb1b243\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 28932  - 10/07/2026, 10:43:01 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"8a75f444-e92a-468e-9a53-64057efea2c3\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# Subtest: whole-page single returns source without reference; regions do not create source\n",
  "ok 295 - whole-page single returns source without reference; regions do not create source\n",
  "  ---\n",
  "  duration_ms: 5.127458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: model version, endpoint, activity and model identity changes fail before dispatch\n",
  "ok 296 - model version, endpoint, activity and model identity changes fail before dispatch\n",
  "  ---\n",
  "  duration_ms: 0.987292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: source evidence and strict independent protocol retain separate failure meanings\n",
  "ok 297 - source evidence and strict independent protocol retain separate failure meanings\n",
  "  ---\n",
  "  duration_ms: 0.884\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: absence of Flash preserves single-call complete-card fallback\n",
  "ok 298 - absence of Flash preserves single-call complete-card fallback\n",
  "  ---\n",
  "  duration_ms: 0.219917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: missing cropped title cannot be disguised by the readable recovery placeholder\n",
  "ok 299 - missing cropped title cannot be disguised by the readable recovery placeholder\n",
  "  ---\n",
  "  duration_ms: 0.095916\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: private persisted photo batches, idempotency and revision\n",
  "ok 300 - private persisted photo batches, idempotency and revision # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.3205\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: explicit collection preserves one teaching session, assigns notebook atomically and replays without duplicates\n",
  "ok 301 - explicit collection preserves one teaching session, assigns notebook atomically and replays without duplicates # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.307917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: partial failure, edited titles, target races, authorization and collection before teaching\n",
  "ok 302 - partial failure, edited titles, target races, authorization and collection before teaching # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.042833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通追问忽略模型擅自评估和改写引文，保留讲解（closed=true）\n",
  "ok 303 - 普通追问忽略模型擅自评估和改写引文，保留讲解（closed=true）\n",
  "  ---\n",
  "  duration_ms: 34.393875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通追问忽略模型擅自评估和改写引文，保留讲解（closed=false）\n",
  "ok 304 - 普通追问忽略模型擅自评估和改写引文，保留讲解（closed=false）\n",
  "  ---\n",
  "  duration_ms: 0.633\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通追问附带评估和 ask 不替换题目或宣布结束\n",
  "ok 305 - 普通追问附带评估和 ask 不替换题目或宣布结束\n",
  "  ---\n",
  "  duration_ms: 0.465916\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通追问附带评估和 finish 不替换题目或宣布结束\n",
  "ok 306 - 普通追问附带评估和 finish 不替换题目或宣布结束\n",
  "  ---\n",
  "  duration_ms: 0.36625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 正式提交仍拒绝模型改写本次原话作为评估证据\n",
  "ok 307 - 正式提交仍拒绝模型改写本次原话作为评估证据\n",
  "  ---\n",
  "  duration_ms: 1.201542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 已评估题补充步骤经真实服务边界保存讲解，不新增作答、不替换题目且可继续追问\n",
  "ok 308 - 已评估题补充步骤经真实服务边界保存讲解，不新增作答、不替换题目且可继续追问\n",
  "  ---\n",
  "  duration_ms: 3.145166\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通追问的无效讲解字段仍拒绝，不能用去掉评估绕过协议\n",
  "ok 309 - 普通追问的无效讲解字段仍拒绝，不能用去掉评估绕过协议\n",
  "  ---\n",
  "  duration_ms: 1.434333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 已结束题显式 dialogue_chat 仍以 start_practice 开始新题\n",
  "ok 310 - 已结束题显式 dialogue_chat 仍以 start_practice 开始新题\n",
  "  ---\n",
  "  duration_ms: 0.511625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 已结束题显式 dialogue_start 仍以 start_practice 开始新题\n",
  "ok 311 - 已结束题显式 dialogue_start 仍以 start_practice 开始新题\n",
  "  ---\n",
  "  duration_ms: 0.316875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通追问即使模型未给评估但擅自出新题，也不替换当前题\n",
  "ok 312 - 普通追问即使模型未给评估但擅自出新题，也不替换当前题\n",
  "  ---\n",
  "  duration_ms: 1.285584\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo latency accepts only an owned session and a valid bounded report\n",
  "ok 313 - photo latency accepts only an owned session and a valid bounded report\n",
  "  ---\n",
  "  duration_ms: 2.560958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo map and chat forward one trace into model attempts\n",
  "ok 314 - photo map and chat forward one trace into model attempts\n",
  "  ---\n",
  "  duration_ms: 1.103584\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: cancelled photo map records a cancelled model attempt with the same trace\n",
  "ok 315 - cancelled photo map records a cancelled model attempt with the same trace\n",
  "  ---\n",
  "  duration_ms: 0.286292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: closing a completed map response keeps the server outcome successful\n",
  "ok 316 - closing a completed map response keeps the server outcome successful\n",
  "  ---\n",
  "  duration_ms: 6.67375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: manual crop: actual HTTP, image cropping and isolated PostgreSQL with deterministic AI substitute\n",
  "ok 317 - manual crop: actual HTTP, image cropping and isolated PostgreSQL with deterministic AI substitute # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.3535\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: public enrollment revision replaces two effective mistakes with one while retaining history and fencing old entries\n",
  "ok 318 - public enrollment revision replaces two effective mistakes with one while retaining history and fencing old entries # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.300458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: explicit solve returns a complete private solution without enrolling and rejects a stale revision\n",
  "ok 319 - explicit solve returns a complete private solution without enrolling and rejects a stale revision\n",
  "  ---\n",
  "  duration_ms: 1.488417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Student chat session provider resolves the Prisma token\n",
  "ok 320 - Student chat session provider resolves the Prisma token\n",
  "  ---\n",
  "  duration_ms: 4.606042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练指令选择透传取消信号，且不写入会话状态\n",
  "ok 321 - 配置教练指令选择透传取消信号，且不写入会话状态\n",
  "  ---\n",
  "  duration_ms: 0.170042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练在选择指令前已经取消时不调用模型\n",
  "ok 322 - 配置教练在选择指令前已经取消时不调用模型\n",
  "  ---\n",
  "  duration_ms: 0.453625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Student wrong-question analysis starts without a custom fetcher provider\n",
  "ok 323 - Student wrong-question analysis starts without a custom fetcher provider\n",
  "  ---\n",
  "  duration_ms: 1.62275\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 32316  - 10/07/2026, 10:43:15 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6352\n",
  "# [Nest] 32316  - 10/07/2026, 10:43:15 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=9648\n",
  "# [Nest] 32316  - 10/07/2026, 10:43:15 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=8 totalChars=9664\n",
  "# [Nest] 32316  - 10/07/2026, 10:43:15 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6069\n",
  "# [Nest] 32316  - 10/07/2026, 10:43:15 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6068\n",
  "# [Nest] 32316  - 10/07/2026, 10:43:15 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6053\n",
  "# [Nest] 32316  - 10/07/2026, 10:43:15 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=17865\n",
  "# [Nest] 32316  - 10/07/2026, 10:43:15 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6062\n",
  "# [Nest] 32316  - 10/07/2026, 10:43:15 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6352\n",
  "# [Nest] 32316  - 10/07/2026, 10:43:15 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=9648\n",
  "# [Nest] 32316  - 10/07/2026, 10:43:15 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=8 totalChars=9664\n",
  "# [Nest] 32316  - 10/07/2026, 10:43:15 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6069\n",
  "# [Nest] 32316  - 10/07/2026, 10:43:15 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6068\n",
  "# [Nest] 32316  - 10/07/2026, 10:43:15 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6053\n",
  "# [Nest] 32316  - 10/07/2026, 10:43:15 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=17865\n",
  "# [Nest] 32316  - 10/07/2026, 10:43:15 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6062\n",
  "# [Nest] 32316  - 10/07/2026, 10:43:15 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6067\n",
  "# [Nest] 32316  - 10/07/2026, 10:43:15 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=6 totalChars=6000\n",
  "# Subtest: 配置教练非流式入口绑定超出最近12条的服务端题卡\n",
  "ok 324 - 配置教练非流式入口绑定超出最近12条的服务端题卡\n",
  "  ---\n",
  "  duration_ms: 6.013709\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练非流式入口在历史裁剪后保留完整长题面和选项\n",
  "ok 325 - 配置教练非流式入口在历史裁剪后保留完整长题面和选项\n",
  "  ---\n",
  "  duration_ms: 0.52875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练非流式入口拒绝另一会话的同ID题卡且不调用模型\n",
  "ok 326 - 配置教练非流式入口拒绝另一会话的同ID题卡且不调用模型\n",
  "  ---\n",
  "  duration_ms: 0.38875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练非流式模型请求保留超12条历史之外的完整图片和题卡\n",
  "ok 327 - 配置教练非流式模型请求保留超12条历史之外的完整图片和题卡\n",
  "  ---\n",
  "  duration_ms: 0.376416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练非流式图片选择区分最初和最近且不读另一会话\n",
  "ok 328 - 配置教练非流式图片选择区分最初和最近且不读另一会话\n",
  "  ---\n",
  "  duration_ms: 0.506667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练非流式最近图片未完成时不退回旧图\n",
  "ok 329 - 配置教练非流式最近图片未完成时不退回旧图\n",
  "  ---\n",
  "  duration_ms: 0.330875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练非流式图片12000预算以内完整保留，超预算不用节选冒充完整题面\n",
  "ok 330 - 配置教练非流式图片12000预算以内完整保留，超预算不用节选冒充完整题面\n",
  "  ---\n",
  "  duration_ms: 0.632542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练流式入口绑定超出最近12条的服务端题卡\n",
  "ok 331 - 配置教练流式入口绑定超出最近12条的服务端题卡\n",
  "  ---\n",
  "  duration_ms: 1.46675\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练流式入口在历史裁剪后保留完整长题面和选项\n",
  "ok 332 - 配置教练流式入口在历史裁剪后保留完整长题面和选项\n",
  "  ---\n",
  "  duration_ms: 0.498416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练流式入口拒绝另一会话的同ID题卡且不调用模型\n",
  "ok 333 - 配置教练流式入口拒绝另一会话的同ID题卡且不调用模型\n",
  "  ---\n",
  "  duration_ms: 0.449208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练流式模型请求保留超12条历史之外的完整图片和题卡\n",
  "ok 334 - 配置教练流式模型请求保留超12条历史之外的完整图片和题卡\n",
  "  ---\n",
  "  duration_ms: 0.373333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练流式图片选择区分最初和最近且不读另一会话\n",
  "ok 335 - 配置教练流式图片选择区分最初和最近且不读另一会话\n",
  "  ---\n",
  "  duration_ms: 0.384375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练流式最近图片未完成时不退回旧图\n",
  "ok 336 - 配置教练流式最近图片未完成时不退回旧图\n",
  "  ---\n",
  "  duration_ms: 0.270667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练流式图片12000预算以内完整保留，超预算不用节选冒充完整题面\n",
  "ok 337 - 配置教练流式图片12000预算以内完整保留，超预算不用节选冒充完整题面\n",
  "  ---\n",
  "  duration_ms: 4.19\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练流式图片快照排除当前轮和之后的消息\n",
  "ok 338 - 配置教练流式图片快照排除当前轮和之后的消息\n",
  "  ---\n",
  "  duration_ms: 0.325459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练普通聊天不查题卡，保留原有历史预算\n",
  "ok 339 - 配置教练普通聊天不查题卡，保留原有历史预算\n",
  "  ---\n",
  "  duration_ms: 0.204083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: published lesson without knowledge points uses the configured textbook, not unrelated materials\n",
  "ok 340 - published lesson without knowledge points uses the configured textbook, not unrelated materials\n",
  "  ---\n",
  "  duration_ms: 1.732208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: assigned course without a default textbook uses only its project bindings\n",
  "ok 341 - assigned course without a default textbook uses only its project bindings\n",
  "  ---\n",
  "  duration_ms: 0.767958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: inaccessible or unavailable textbooks cannot leak through the course binding\n",
  "ok 342 - inaccessible or unavailable textbooks cannot leak through the course binding\n",
  "  ---\n",
  "  duration_ms: 1.018291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: unassigned unbound lessons, archived lessons and non-student actors are rejected\n",
  "ok 343 - unassigned unbound lessons, archived lessons and non-student actors are rejected\n",
  "  ---\n",
  "  duration_ms: 0.633834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=1\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=1\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [StudentService] [sendMessage] 选库对话模型调用失败\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [StudentService] [sendMessage] 模型 7 调用失败，已切换备用模型 19\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=14\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=1 totalChars=26\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=stream_failed elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=stream_failed elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=stream_failed elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=stream_failed elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=stream_failed elapsedMs=1 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [StudentService] [sendMessage] ordinary_chat_model_failed\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=stream_failed elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelId=7\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] provider=openai\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] modelCode=test-model\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmCalled=true\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] fallbackUsed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] responseLength=9\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] llmFailed=false\n",
  "# [Nest] 33082  - 10/07/2026, 10:43:19 PM     LOG [StudentService] [sendMessage] ========================\n",
  "# Subtest: 未选教材的普通消息直接调用模型，不检索教材也不附加教练提示词\n",
  "ok 344 - 未选教材的普通消息直接调用模型，不检索教材也不附加教练提示词\n",
  "  ---\n",
  "  duration_ms: 3.67125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 未选教材的问候也交给普通模型，而不是本地教练话术\n",
  "ok 345 - 未选教材的问候也交给普通模型，而不是本地教练话术\n",
  "  ---\n",
  "  duration_ms: 0.579167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 未选教材的流式消息直接调用模型，不检索教材也不附加教练提示词\n",
  "ok 346 - 未选教材的流式消息直接调用模型，不检索教材也不附加教练提示词\n",
  "  ---\n",
  "  duration_ms: 1.138125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 选库空检索仍调用模型：你好\n",
  "ok 347 - 选库空检索仍调用模型：你好\n",
  "  ---\n",
  "  duration_ms: 0.340625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 流式选库空检索仍调用模型：你好\n",
  "ok 348 - 流式选库空检索仍调用模型：你好\n",
  "  ---\n",
  "  duration_ms: 0.320166\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 选库空检索仍调用模型：这么快\n",
  "ok 349 - 选库空检索仍调用模型：这么快\n",
  "  ---\n",
  "  duration_ms: 0.232833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 流式选库空检索仍调用模型：这么快\n",
  "ok 350 - 流式选库空检索仍调用模型：这么快\n",
  "  ---\n",
  "  duration_ms: 0.259916\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 选库空检索仍调用模型：上一句是什么意思？\n",
  "ok 351 - 选库空检索仍调用模型：上一句是什么意思？\n",
  "  ---\n",
  "  duration_ms: 0.201375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 流式选库空检索仍调用模型：上一句是什么意思？\n",
  "ok 352 - 流式选库空检索仍调用模型：上一句是什么意思？\n",
  "  ---\n",
  "  duration_ms: 0.696875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 选库空检索仍调用模型：讲一个教材外的科学例子\n",
  "ok 353 - 选库空检索仍调用模型：讲一个教材外的科学例子\n",
  "  ---\n",
  "  duration_ms: 0.448834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 流式选库空检索仍调用模型：讲一个教材外的科学例子\n",
  "ok 354 - 流式选库空检索仍调用模型：讲一个教材外的科学例子\n",
  "  ---\n",
  "  duration_ms: 0.347875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 选库对话模型失败返回可重试提示，不冒充教材无内容\n",
  "ok 355 - 选库对话模型失败返回可重试提示，不冒充教材无内容\n",
  "  ---\n",
  "  duration_ms: 0.35425\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通对话主模型过载时切换到下一位可用老师，并保存新的选择\n",
  "ok 356 - 普通对话主模型过载时切换到下一位可用老师，并保存新的选择\n",
  "  ---\n",
  "  duration_ms: 0.216125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 选库普通聊天不会因后台配置而隐式转入配置教练\n",
  "ok 357 - 选库普通聊天不会因后台配置而隐式转入配置教练\n",
  "  ---\n",
  "  duration_ms: 0.472667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 配置教练的历史清理不删除学生提到引用来源的原话\n",
  "ok 358 - 配置教练的历史清理不删除学生提到引用来源的原话\n",
  "  ---\n",
  "  duration_ms: 0.187292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 默认日志和学生成功响应不携带合成敏感标记\n",
  "ok 359 - 默认日志和学生成功响应不携带合成敏感标记\n",
  "  ---\n",
  "  duration_ms: 0.150917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 选库连续对话每轮携带背景和上一轮消息\n",
  "ok 360 - 选库连续对话每轮携带背景和上一轮消息\n",
  "  ---\n",
  "  duration_ms: 0.359084\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 教师指令和历史在普通连续对话中一起传给模型\n",
  "ok 361 - 教师指令和历史在普通连续对话中一起传给模型\n",
  "  ---\n",
  "  duration_ms: 0.410125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 教师指令和历史在流式连续对话中一起传给模型\n",
  "ok 362 - 教师指令和历史在流式连续对话中一起传给模型\n",
  "  ---\n",
  "  duration_ms: 0.523917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通流中途失败不重调模型、保存半段但不标成功\n",
  "ok 363 - 普通流中途失败不重调模型、保存半段但不标成功\n",
  "  ---\n",
  "  duration_ms: 4.645167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 停止传到模型并阻止完成落库\n",
  "ok 364 - 停止传到模型并阻止完成落库\n",
  "  ---\n",
  "  duration_ms: 1.498833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP 断开经 LearningUnit 路由与兼容适配传到普通聊天模型，响应不再写完成事件\n",
  "ok 365 - HTTP 断开经 LearningUnit 路由与兼容适配传到普通聊天模型，响应不再写完成事件\n",
  "  ---\n",
  "  duration_ms: 582.911583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 只有空白的流式回复保存失败过程，不记成功回答\n",
  "ok 366 - 只有空白的流式回复保存失败过程，不记成功回答\n",
  "  ---\n",
  "  duration_ms: 0.388375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 识图结果交给选择的老师，识图失败不继续无图回答 streaming=false\n",
  "ok 367 - 识图结果交给选择的老师，识图失败不继续无图回答 streaming=false\n",
  "  ---\n",
  "  duration_ms: 0.5405\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 识图结果交给选择的老师，识图失败不继续无图回答 streaming=true\n",
  "ok 368 - 识图结果交给选择的老师，识图失败不继续无图回答 streaming=true\n",
  "  ---\n",
  "  duration_ms: 0.254292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 同会话后续追问重读服务端识图快照，保留用户原话 streaming=false withKb=false\n",
  "ok 369 - 同会话后续追问重读服务端识图快照，保留用户原话 streaming=false withKb=false\n",
  "  ---\n",
  "  duration_ms: 0.625875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 同会话后续追问重读服务端识图快照，保留用户原话 streaming=false withKb=true\n",
  "ok 370 - 同会话后续追问重读服务端识图快照，保留用户原话 streaming=false withKb=true\n",
  "  ---\n",
  "  duration_ms: 1.089083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 同会话后续追问重读服务端识图快照，保留用户原话 streaming=true withKb=false\n",
  "ok 371 - 同会话后续追问重读服务端识图快照，保留用户原话 streaming=true withKb=false\n",
  "  ---\n",
  "  duration_ms: 1.267041\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 同会话后续追问重读服务端识图快照，保留用户原话 streaming=true withKb=true\n",
  "ok 372 - 同会话后续追问重读服务端识图快照，保留用户原话 streaming=true withKb=true\n",
  "  ---\n",
  "  duration_ms: 0.868875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 图片识别完成后回答失败仍保存快照，刷新后可追问；识别失败不留成功快照\n",
  "ok 373 - 图片识别完成后回答失败仍保存快照，刷新后可追问；识别失败不留成功快照\n",
  "  ---\n",
  "  duration_ms: 1.644208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 停止发生在识别成功之后仍可刷新读取该图，非流式模型失败也保留快照\n",
  "ok 374 - 停止发生在识别成功之后仍可刷新读取该图，非流式模型失败也保留快照\n",
  "  ---\n",
  "  duration_ms: 0.901167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 超过12条历史后仍可选择最初题图，完整条件不按1500字截断，新图不覆盖首图\n",
  "ok 375 - 超过12条历史后仍可选择最初题图，完整条件不按1500字截断，新图不覆盖首图\n",
  "  ---\n",
  "  duration_ms: 1.669792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 客户端伪造的识别快照不能变成已读题图\n",
  "ok 376 - 客户端伪造的识别快照不能变成已读题图\n",
  "  ---\n",
  "  duration_ms: 0.270125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 讲新题要求从最开始一步讲不绑定旧首图 streaming=false\n",
  "ok 377 - 讲新题要求从最开始一步讲不绑定旧首图 streaming=false\n",
  "  ---\n",
  "  duration_ms: 0.368334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 讲新题要求从最开始一步讲不绑定旧首图 streaming=true\n",
  "ok 378 - 讲新题要求从最开始一步讲不绑定旧首图 streaming=true\n",
  "  ---\n",
  "  duration_ms: 0.249833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 报告工具判断为普通聊天后，非流式入口仍使用原普通模型路径\n",
  "ok 379 - 报告工具判断为普通聊天后，非流式入口仍使用原普通模型路径\n",
  "  ---\n",
  "  duration_ms: 0.319167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: upload recognition reads the original picture into the GPT/Kimi coach without calling OCR\n",
  "ok 380 - upload recognition reads the original picture into the GPT/Kimi coach without calling OCR\n",
  "  ---\n",
  "  duration_ms: 4.051209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: streamed upload persists a private draft only after the recognized card is complete\n",
  "ok 381 - streamed upload persists a private draft only after the recognized card is complete\n",
  "  ---\n",
  "  duration_ms: 2.827833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: stream endpoint forwards display previews before the final card without raw model deltas\n",
  "ok 382 - stream endpoint forwards display previews before the final card without raw model deltas\n",
  "  ---\n",
  "  duration_ms: 1.521333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: an interrupted preview never creates a draft or source image\n",
  "ok 383 - an interrupted preview never creates a draft or source image\n",
  "  ---\n",
  "  duration_ms: 1.007917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 学习地图流在展示片段后才发送已保存的最终快照\n",
  "ok 384 - 学习地图流在展示片段后才发送已保存的最终快照\n",
  "  ---\n",
  "  duration_ms: 0.268416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 精简识别卡必须由教练生成完整讲解，不能把短提示当解析\n",
  "ok 385 - 精简识别卡必须由教练生成完整讲解，不能把短提示当解析\n",
  "  ---\n",
  "  duration_ms: 1.304417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: confirmation accepts 0 prepared variants without creating an empty training set\n",
  "ok 386 - confirmation accepts 0 prepared variants without creating an empty training set\n",
  "  ---\n",
  "  duration_ms: 0.877416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: confirmation accepts 5 prepared variants without creating an empty training set\n",
  "ok 387 - confirmation accepts 5 prepared variants without creating an empty training set\n",
  "  ---\n",
  "  duration_ms: 0.387709\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: only a complete five-question submission can mark the uploaded wrong question mastered\n",
  "ok 388 - only a complete five-question submission can mark the uploaded wrong question mastered\n",
  "  ---\n",
  "  duration_ms: 0.530083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a partial five-question submission is rejected before changing training state\n",
  "ok 389 - a partial five-question submission is rejected before changing training state\n",
  "  ---\n",
  "  duration_ms: 0.631959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: closing the upload stream aborts its recognition request and removes staging image\n",
  "ok 390 - closing the upload stream aborts its recognition request and removes staging image\n",
  "  ---\n",
  "  duration_ms: 7.813875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 校正的选项、标准答案和原作答一致写入题库及辅导上下文\n",
  "ok 391 - 校正的选项、标准答案和原作答一致写入题库及辅导上下文\n",
  "  ---\n",
  "  duration_ms: 0.479\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 缺选项草稿可补齐，未补齐不能入库；无编辑不调用模型\n",
  "ok 392 - 缺选项草稿可补齐，未补齐不能入库；无编辑不调用模型\n",
  "  ---\n",
  "  duration_ms: 0.436375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 无效核对输入不写库：{\"options\":[{\"label\":\"A\",\"content\":\"\"},{\"label\":\"B\",\"content\":\"b\"}]}\n",
  "ok 393 - 无效核对输入不写库：{\"options\":[{\"label\":\"A\",\"content\":\"\"},{\"label\":\"B\",\"content\":\"b\"}]}\n",
  "  ---\n",
  "  duration_ms: 0.077\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 无效核对输入不写库：{\"options\":[{\"label\":\"A\",\"content\":\"a\"},{\"label\":\"A\",\"content\":\"b\"}]}\n",
  "ok 394 - 无效核对输入不写库：{\"options\":[{\"label\":\"A\",\"content\":\"a\"},{\"label\":\"A\",\"content\":\"b\"}]}\n",
  "  ---\n",
  "  duration_ms: 0.05\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 无效核对输入不写库：{\"options\":[{\"label\":\"A\",\"content\":\"a\"}]}\n",
  "ok 395 - 无效核对输入不写库：{\"options\":[{\"label\":\"A\",\"content\":\"a\"}]}\n",
  "  ---\n",
  "  duration_ms: 0.091084\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 无效核对输入不写库：{\"userAnswer\":\"C\"}\n",
  "ok 396 - 无效核对输入不写库：{\"userAnswer\":\"C\"}\n",
  "  ---\n",
  "  duration_ms: 0.065584\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 无效核对输入不写库：{\"userAnswer\":\"A,B\"}\n",
  "ok 397 - 无效核对输入不写库：{\"userAnswer\":\"A,B\"}\n",
  "  ---\n",
  "  duration_ms: 0.052792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 无效核对输入不写库：{\"title\":\"\"}\n",
  "ok 398 - 无效核对输入不写库：{\"title\":\"\"}\n",
  "  ---\n",
  "  duration_ms: 0.090834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 核验失败保留草稿，未抢占或创建题目\n",
  "ok 399 - 核验失败保留草稿，未抢占或创建题目\n",
  "  ---\n",
  "  duration_ms: 0.184167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 多选原作答和正确选项标记不会按单选处理\n",
  "ok 400 - 多选原作答和正确选项标记不会按单选处理\n",
  "  ---\n",
  "  duration_ms: 0.167583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 旧短提示地图重新生成且保留对话与阶段（stream=false）\n",
  "ok 401 - 旧短提示地图重新生成且保留对话与阶段（stream=false）\n",
  "  ---\n",
  "  duration_ms: 0.411917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 旧短提示地图重新生成且保留对话与阶段（stream=true）\n",
  "ok 402 - 旧短提示地图重新生成且保留对话与阶段（stream=true）\n",
  "  ---\n",
  "  duration_ms: 0.340292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 追问流先展示后保存，断流不改变对话（failure=false）\n",
  "ok 403 - 追问流先展示后保存，断流不改变对话（failure=false）\n",
  "  ---\n",
  "  duration_ms: 0.49475\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 追问流先展示后保存，断流不改变对话（failure=true）\n",
  "ok 404 - 追问流先展示后保存，断流不改变对话（failure=true）\n",
  "  ---\n",
  "  duration_ms: 0.072666\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"353fc92c-be8f-45bf-b7ae-a3a85804a5aa\",\"attempt\":1,\"modelId\":1,\"modelCode\":\"glm-5.3-flash\",\"elapsedMs\":0}\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"353fc92c-be8f-45bf-b7ae-a3a85804a5aa\",\"attempt\":1,\"modelId\":1,\"modelCode\":\"glm-5.3-flash\",\"firstContentMs\":0,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"10c1fcd1-0713-4d6d-8d0d-979df7b426f5\",\"phase\":\"guide\",\"reason\":\"invalid_json\",\"modelId\":9}\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"10c1fcd1-0713-4d6d-8d0d-979df7b426f5\",\"attempt\":1,\"modelId\":9,\"elapsedMs\":1,\"outcome\":\"success_text_fallback\"}\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"5357be4a-65ac-4f96-94a4-68c415871712\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"upstream_timeout\",\"upstreamStatus\":504}\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"5357be4a-65ac-4f96-94a4-68c415871712\",\"attempt\":2,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"089cb82a-0fb6-45c0-92f3-7208bd93af5c\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"427989dd-0382-4526-b68b-0d75c8e04615\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"894c58b5-6453-4694-a179-d4196f6f3fa7\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"upstream_http\",\"upstreamStatus\":400}\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"3328eeaa-53f0-475c-8a61-e36e8ab65d4a\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"a2561952-d886-4338-849a-2b14a26a3caa\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"fa186698-64f3-4946-935a-45c6e0f40799\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"7821dcd4-32ad-440a-ae10-b8937da932f5\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"8d290253-64d2-4e94-9e17-6b1045631129\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"587ea9c7-e2cd-42ca-994e-cc7a512ca9d3\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":8,\"outcome\":\"success\"}\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"450a5818-b0ae-4888-b7b0-c1bf2eba897c\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"bd3609fe-b738-4592-be4d-a24a0408d772\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"empty_content\",\"upstreamStatus\":200}\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"873d16b2-e7f2-47d0-a96c-4e06cdba5de9\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"9b88f1b0-89fc-4716-9f13-024e2cd3c27e\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"fa9e318e-9bd9-4a51-8a97-e1e77842bf0b\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"efc932b6-35f8-49bb-9d67-0a4966085ba6\",\"attempt\":1,\"modelId\":6,\"elapsedMs\":0,\"outcome\":\"cancelled\"}\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 33891  - 10/07/2026, 10:43:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"250252e7-a3b1-4bb7-b86c-c00fa3b8b604\",\"attempt\":1,\"modelId\":6,\"elapsedMs\":0,\"outcome\":\"cancelled\"}\n",
  "# Subtest: 简单错题地图只保留必要步骤和具体错因，复杂题仍保留分段\n",
  "ok 405 - 简单错题地图只保留必要步骤和具体错因，复杂题仍保留分段\n",
  "  ---\n",
  "  duration_ms: 1.654292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 简单错题的流式旧标题输出在保存前压缩为两段\n",
  "ok 406 - 简单错题的流式旧标题输出在保存前压缩为两段\n",
  "  ---\n",
  "  duration_ms: 0.699708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 图片识别只记录已选 GLM Flash 的一次尝试，且不记录题目、凭据或上游错误正文\n",
  "ok 407 - 图片识别只记录已选 GLM Flash 的一次尝试，且不记录题目、凭据或上游错误正文\n",
  "  ---\n",
  "  duration_ms: 26.769125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question analysis uses the configured Gateway alias and scopes the record to its learner\n",
  "ok 408 - wrong-question analysis uses the configured Gateway alias and scopes the record to its learner\n",
  "  ---\n",
  "  duration_ms: 0.890625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question analysis rejects another learner record before calling AI\n",
  "ok 409 - wrong-question analysis rejects another learner record before calling AI\n",
  "  ---\n",
  "  duration_ms: 0.7745\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 互动辅导可使用已启用的 DeepSeek 文本模型，并安全降级可读但非 JSON 的回复\n",
  "ok 410 - 互动辅导可使用已启用的 DeepSeek 文本模型，并安全降级可读但非 JSON 的回复\n",
  "  ---\n",
  "  duration_ms: 1.264541\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 互动辅导的网关首选模型失败时，会继续尝试下一个已启用模型\n",
  "ok 411 - 互动辅导的网关首选模型失败时，会继续尝试下一个已启用模型\n",
  "  ---\n",
  "  duration_ms: 0.509708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Student V1 HTTP adapter delegates wrong-question analysis to the dedicated deep module\n",
  "ok 412 - Student V1 HTTP adapter delegates wrong-question analysis to the dedicated deep module\n",
  "  ---\n",
  "  duration_ms: 0.418083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded image recognition selects a tested GLM Flash model instead of the first unrelated active model\n",
  "ok 413 - uploaded image recognition selects a tested GLM Flash model instead of the first unrelated active model\n",
  "  ---\n",
  "  duration_ms: 0.357291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded image recognition reuses the configured GPT/Kimi model endpoint when no Gateway alias exists\n",
  "ok 414 - uploaded image recognition reuses the configured GPT/Kimi model endpoint when no Gateway alias exists\n",
  "  ---\n",
  "  duration_ms: 0.728375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded coach uses the standard proxy-aware transport used by ordinary student chat\n",
  "ok 415 - uploaded coach uses the standard proxy-aware transport used by ordinary student chat\n",
  "  ---\n",
  "  duration_ms: 0.359166\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded image recognition exposes a safe 503 diagnostic when the model endpoint rejects the request\n",
  "ok 416 - uploaded image recognition exposes a safe 503 diagnostic when the model endpoint rejects the request\n",
  "  ---\n",
  "  duration_ms: 0.469375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded image recognition accepts a valid JSON card wrapped in model prose and a code fence\n",
  "ok 417 - uploaded image recognition accepts a valid JSON card wrapped in model prose and a code fence\n",
  "  ---\n",
  "  duration_ms: 0.2315\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded image recognition retries once with a compact JSON instruction after an incomplete model reply\n",
  "ok 418 - uploaded image recognition retries once with a compact JSON instruction after an incomplete model reply\n",
  "  ---\n",
  "  duration_ms: 0.249917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded image recognition returns the reviewable card without waiting for variant generation\n",
  "ok 419 - uploaded image recognition returns the reviewable card without waiting for variant generation\n",
  "  ---\n",
  "  duration_ms: 0.155708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded image recognition prefers the complete card over an earlier reasoning JSON object\n",
  "ok 420 - uploaded image recognition prefers the complete card over an earlier reasoning JSON object\n",
  "  ---\n",
  "  duration_ms: 0.197792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded image recognition selects GLM Flash directly and leaves enough output for a complete card\n",
  "ok 421 - uploaded image recognition selects GLM Flash directly and leaves enough output for a complete card\n",
  "  ---\n",
  "  duration_ms: 0.208959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded image recognition sends a real first-content signal before the final validated card\n",
  "ok 422 - uploaded image recognition sends a real first-content signal before the final validated card\n",
  "  ---\n",
  "  duration_ms: 8.677958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: streaming recognition retries once when the streamed JSON is incomplete\n",
  "ok 423 - streaming recognition retries once when the streamed JSON is incomplete\n",
  "  ---\n",
  "  duration_ms: 0.524625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded image recognition turns empty provider content into a safe 503 instead of a 500\n",
  "ok 424 - uploaded image recognition turns empty provider content into a safe 503 instead of a 500\n",
  "  ---\n",
  "  duration_ms: 0.503792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded choice recognition preserves available options including incomplete editable drafts\n",
  "ok 425 - uploaded choice recognition preserves available options including incomplete editable drafts\n",
  "  ---\n",
  "  duration_ms: 0.336625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 校正题面的标准答案核验：{\"solvable\":true,\"correctAnswer\":\"A\",\"analysis\":\"重新求解依据\"}\n",
  "ok 426 - 校正题面的标准答案核验：{\"solvable\":true,\"correctAnswer\":\"A\",\"analysis\":\"重新求解依据\"}\n",
  "  ---\n",
  "  duration_ms: 0.216917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 校正题面的标准答案核验：{\"solvable\":true,\"correctAnswer\":\"Z\",\"analysis\":\"无效标签\"}\n",
  "ok 427 - 校正题面的标准答案核验：{\"solvable\":true,\"correctAnswer\":\"Z\",\"analysis\":\"无效标签\"}\n",
  "  ---\n",
  "  duration_ms: 0.101916\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 校正题面的标准答案核验：{\"solvable\":false,\"correctAnswer\":\"A\",\"analysis\":\"条件不足\"}\n",
  "ok 428 - 校正题面的标准答案核验：{\"solvable\":false,\"correctAnswer\":\"A\",\"analysis\":\"条件不足\"}\n",
  "  ---\n",
  "  duration_ms: 0.123292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 追问兼容流必须正常结束，不能将EOF当作完成（completed=false）\n",
  "ok 429 - 追问兼容流必须正常结束，不能将EOF当作完成（completed=false）\n",
  "  ---\n",
  "  duration_ms: 0.531\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 追问兼容流必须正常结束，不能将EOF当作完成（completed=true）\n",
  "ok 430 - 追问兼容流必须正常结束，不能将EOF当作完成（completed=true）\n",
  "  ---\n",
  "  duration_ms: 0.300334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded recognition cancellation before-content reaches the gateway and never repairs or completes\n",
  "ok 431 - uploaded recognition cancellation before-content reaches the gateway and never repairs or completes\n",
  "  ---\n",
  "  duration_ms: 0.239792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded recognition cancellation after-content reaches the gateway and never repairs or completes\n",
  "ok 432 - uploaded recognition cancellation after-content reaches the gateway and never repairs or completes\n",
  "  ---\n",
  "  duration_ms: 0.207792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded recognition cancellation before-start reaches the gateway and never repairs or completes\n",
  "ok 433 - uploaded recognition cancellation before-start reaches the gateway and never repairs or completes\n",
  "  ---\n",
  "  duration_ms: 0.040209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: legacy mastery Adapter owns only the deprecated isMastered field and preserves the HTTP response\n",
  "ok 434 - legacy mastery Adapter owns only the deprecated isMastered field and preserves the HTTP response\n",
  "  ---\n",
  "  duration_ms: 0.667917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: legacy mastery Adapter does not write another learner's wrong question\n",
  "ok 435 - legacy mastery Adapter does not write another learner's wrong question\n",
  "  ---\n",
  "  duration_ms: 0.263292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 34409  - 10/07/2026, 10:43:22 PM     LOG [StudentReadAloudService] {\"event\":\"read_aloud_wait_started\",\"taskId\":\"9644e01f-6cf4-444b-851e-c5d9c2df6d68\",\"cacheStatus\":\"miss\"}\n",
  "# [Nest] 34409  - 10/07/2026, 10:43:22 PM     LOG [StudentReadAloudService] {\"event\":\"read_aloud_wait_finished\",\"taskId\":\"9644e01f-6cf4-444b-851e-c5d9c2df6d68\",\"cacheStatus\":\"miss\",\"outcome\":\"success\",\"durationMs\":0}\n",
  "# [Nest] 34409  - 10/07/2026, 10:43:22 PM     LOG [StudentReadAloudService] {\"event\":\"read_aloud_wait_started\",\"taskId\":\"9644e01f-6cf4-444b-851e-c5d9c2df6d68\",\"cacheStatus\":\"hit\"}\n",
  "# [Nest] 34409  - 10/07/2026, 10:43:22 PM     LOG [StudentReadAloudService] {\"event\":\"read_aloud_wait_finished\",\"taskId\":\"9644e01f-6cf4-444b-851e-c5d9c2df6d68\",\"cacheStatus\":\"hit\",\"outcome\":\"success\",\"durationMs\":0}\n",
  "# [Nest] 34409  - 10/07/2026, 10:43:22 PM     LOG [StudentReadAloudService] {\"event\":\"read_aloud_wait_started\",\"taskId\":\"1984adf4-ec8d-4d85-ac5e-f7fef21eb053\",\"cacheStatus\":\"miss\"}\n",
  "# [Nest] 34409  - 10/07/2026, 10:43:22 PM     LOG [StudentReadAloudService] {\"event\":\"read_aloud_wait_finished\",\"taskId\":\"1984adf4-ec8d-4d85-ac5e-f7fef21eb053\",\"cacheStatus\":\"miss\",\"outcome\":\"success\",\"durationMs\":0}\n",
  "# Subtest: wrongbook map and complete coach prose resolve saved English and share the synthesis cache\n",
  "ok 436 - wrongbook map and complete coach prose resolve saved English and share the synthesis cache\n",
  "  ---\n",
  "  duration_ms: 2.569208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrongbook denies other owners, user messages, incomplete replies and arbitrary references before TTS\n",
  "ok 437 - wrongbook denies other owners, user messages, incomplete replies and arbitrary references before TTS\n",
  "  ---\n",
  "  duration_ms: 0.437334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrongbook rejects changed content and invalid block/source types before synthesis\n",
  "ok 438 - wrongbook rejects changed content and invalid block/source types before synthesis\n",
  "  ---\n",
  "  duration_ms: 0.266208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo learning reads only the linked owned saved assistant and validates changed content\n",
  "ok 439 - photo learning reads only the linked owned saved assistant and validates changed content\n",
  "  ---\n",
  "  duration_ms: 0.658375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded knowledge matching is normalized, subject-scoped, and exact\n",
  "ok 440 - uploaded knowledge matching is normalized, subject-scoped, and exact\n",
  "  ---\n",
  "  duration_ms: 1.200125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded knowledge matching leaves ambiguous and missing labels unbound\n",
  "ok 441 - uploaded knowledge matching leaves ambiguous and missing labels unbound\n",
  "  ---\n",
  "  duration_ms: 0.225125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uploaded knowledge matching does not bind without a subject\n",
  "ok 442 - uploaded knowledge matching does not bind without a subject\n",
  "  ---\n",
  "  duration_ms: 0.123417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 34570  - 10/07/2026, 10:43:25 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 34570  - 10/07/2026, 10:43:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"ee364be0-a2de-4dd7-93a2-95059e8df492\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":1,\"outcome\":\"unauthorized\",\"upstreamStatus\":401}\n",
  "# [Nest] 34570  - 10/07/2026, 10:43:25 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 34570  - 10/07/2026, 10:43:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"7d40e9af-958e-4f29-a418-28b1e946c87f\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"upstream_timeout\",\"upstreamStatus\":504}\n",
  "# [Nest] 34570  - 10/07/2026, 10:43:25 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 34570  - 10/07/2026, 10:43:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"7d40e9af-958e-4f29-a418-28b1e946c87f\",\"attempt\":2,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"upstream_timeout\",\"upstreamStatus\":504}\n",
  "# [Nest] 34570  - 10/07/2026, 10:43:25 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 34570  - 10/07/2026, 10:43:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"bf3e763e-8713-4e30-a217-9b2820ca045d\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"upstream_unavailable\",\"upstreamStatus\":503}\n",
  "# [Nest] 34570  - 10/07/2026, 10:43:25 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=e4a1ea3e-6e9a-4073-9e7f-14384550dc85 mode=chat provider=ollama modelCode=test stage=request_sent elapsedMs=0\n",
  "# Subtest: gateway authentication failure cannot fall through to direct credentials or another model\n",
  "ok 443 - gateway authentication failure cannot fall through to direct credentials or another model\n",
  "  ---\n",
  "  duration_ms: 1.786833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: transient gateway failures try at most two distinct candidates without direct fallback\n",
  "ok 444 - transient gateway failures try at most two distinct candidates without direct fallback\n",
  "  ---\n",
  "  duration_ms: 0.457292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: models routed to one gateway alias are not retried as separate targets\n",
  "ok 445 - models routed to one gateway alias are not retried as separate targets\n",
  "  ---\n",
  "  duration_ms: 0.163417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: existing LlmService compatibility call forwards cancellation to its actual fetch\n",
  "ok 446 - existing LlmService compatibility call forwards cancellation to its actual fetch\n",
  "  ---\n",
  "  duration_ms: 1.171417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: gateway: cancellation before-content aborts transport and closes the stream\n",
  "ok 447 - gateway: cancellation before-content aborts transport and closes the stream\n",
  "  ---\n",
  "  duration_ms: 7.2755\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: gateway: cancellation after-content aborts transport and closes the stream\n",
  "ok 448 - gateway: cancellation after-content aborts transport and closes the stream\n",
  "  ---\n",
  "  duration_ms: 1.657834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: gateway: successful terminal closes without waiting for remote EOF\n",
  "ok 449 - gateway: successful terminal closes without waiting for remote EOF\n",
  "  ---\n",
  "  duration_ms: 1.408\n",
  "  type: 'test'\n",
  "  ...\n",
  "# (node:34806) ExperimentalWarning: The MockTimers API is an experimental feature and might change at any time\n",
  "# (Use `node --trace-warnings ...` to show where the warning was created)\n",
  "# Subtest: gateway: recognition first-content deadline is enforced\n",
  "ok 450 - gateway: recognition first-content deadline is enforced\n",
  "  ---\n",
  "  duration_ms: 1.409083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: gateway: guidance accepts a first answer after the former 12-second cutoff\n",
  "ok 451 - gateway: guidance accepts a first answer after the former 12-second cutoff\n",
  "  ---\n",
  "  duration_ms: 1.132959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: gateway: silent guidance still aborts at the total deadline\n",
  "ok 452 - gateway: silent guidance still aborts at the total deadline\n",
  "  ---\n",
  "  duration_ms: 0.844292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: gateway: total deadline survives receipt of the first content\n",
  "ok 453 - gateway: total deadline survives receipt of the first content\n",
  "  ---\n",
  "  duration_ms: 0.992417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: compatibility: cancellation before-content aborts transport and closes the stream\n",
  "ok 454 - compatibility: cancellation before-content aborts transport and closes the stream\n",
  "  ---\n",
  "  duration_ms: 7.367209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: compatibility: cancellation after-content aborts transport and closes the stream\n",
  "ok 455 - compatibility: cancellation after-content aborts transport and closes the stream\n",
  "  ---\n",
  "  duration_ms: 1.531334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: compatibility: successful terminal closes without waiting for remote EOF\n",
  "ok 456 - compatibility: successful terminal closes without waiting for remote EOF\n",
  "  ---\n",
  "  duration_ms: 1.67075\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: compatibility: recognition first-content deadline is enforced\n",
  "ok 457 - compatibility: recognition first-content deadline is enforced\n",
  "  ---\n",
  "  duration_ms: 1.232333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: compatibility: guidance accepts a first answer after the former 12-second cutoff\n",
  "ok 458 - compatibility: guidance accepts a first answer after the former 12-second cutoff\n",
  "  ---\n",
  "  duration_ms: 0.976708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: compatibility: silent guidance still aborts at the total deadline\n",
  "ok 459 - compatibility: silent guidance still aborts at the total deadline\n",
  "  ---\n",
  "  duration_ms: 0.894292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: compatibility: total deadline survives receipt of the first content\n",
  "ok 460 - compatibility: total deadline survives receipt of the first content\n",
  "  ---\n",
  "  duration_ms: 1.050666\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: guidance legacy completion receives the same cancellation lifecycle\n",
  "ok 461 - guidance legacy completion receives the same cancellation lifecycle\n",
  "  ---\n",
  "  duration_ms: 0.480042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: retry classification preserves terminal failures and stops after visible content\n",
  "ok 462 - retry classification preserves terminal failures and stops after visible content\n",
  "  ---\n",
  "  duration_ms: 0.347334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: caller break releases an upstream iterator without another read\n",
  "ok 463 - caller break releases an upstream iterator without another read\n",
  "  ---\n",
  "  duration_ms: 0.772083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: compatibility stream EOF without its completion frame is not successful\n",
  "ok 464 - compatibility stream EOF without its completion frame is not successful\n",
  "  ---\n",
  "  duration_ms: 1.887041\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: original recognition stream keeps its existing EOF semantics\n",
  "ok 465 - original recognition stream keeps its existing EOF semantics\n",
  "  ---\n",
  "  duration_ms: 0.852334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: empty gateway stream is a terminal empty-content failure\n",
  "ok 466 - empty gateway stream is a terminal empty-content failure\n",
  "  ---\n",
  "  duration_ms: 0.552417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: completion deadline aborts an in-flight gateway request\n",
  "ok 467 - completion deadline aborts an in-flight gateway request\n",
  "  ---\n",
  "  duration_ms: 0.586083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"assessment-001\",\"phase\":\"explain\",\"reason\":\"assessment_missing\",\"modelId\":1}\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":1,\"outcome\":\"success\"}\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"assessment-001\",\"phase\":\"explain\",\"reason\":\"assessment_format\",\"modelId\":1}\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"assessment-001\",\"phase\":\"explain\",\"reason\":\"assessment_format\",\"modelId\":1}\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"assessment-001\",\"phase\":\"explain\",\"reason\":\"assessment_gap_missing\",\"modelId\":1}\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"assessment-001\",\"phase\":\"explain\",\"reason\":\"assessment_ready_evidence\",\"modelId\":1}\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"assessment-001\",\"phase\":\"explain\",\"reason\":\"assessment_quote_source\",\"modelId\":1}\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"assessment-001\",\"phase\":\"explain\",\"reason\":\"invalid_json\",\"modelId\":1}\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"assessment-001\",\"phase\":\"explain\",\"reason\":\"invalid_json\",\"modelId\":1}\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"assessment-001\",\"phase\":\"explain\",\"reason\":\"assessment_missing\",\"modelId\":1}\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"teach_back_assessment_missing\"}\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM    WARN [StudentUploadedWrongQuestionService] {\"event\":\"wrong_question_coaching_evaluation_failed\",\"wrongQuestionId\":7,\"requestId\":\"assessment-001\",\"version\":3,\"phase\":\"explain\",\"protocolVersion\":\"wrong-question-teachback.v2\"}\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"assessment-001\",\"phase\":\"explain\",\"reason\":\"assessment_quote_source\",\"modelId\":1}\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 35114  - 10/07/2026, 10:43:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"assessment-001\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# Subtest: 缺失费曼评估会补评估，复用同轮证据后推进，回复与过关一致\n",
  "ok 468 - 缺失费曼评估会补评估，复用同轮证据后推进，回复与过关一致\n",
  "  ---\n",
  "  duration_ms: 4.073333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 字段格式错误不当作学生不合格，补评估后正常通过\n",
  "ok 469 - 字段格式错误不当作学生不合格，补评估后正常通过\n",
  "  ---\n",
  "  duration_ms: 0.676125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 判定类型错误不当作学生不合格，补评估后正常通过\n",
  "ok 470 - 判定类型错误不当作学生不合格，补评估后正常通过\n",
  "  ---\n",
  "  duration_ms: 0.71575\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 缺失具体缺口不当作学生不合格，补评估后正常通过\n",
  "ok 471 - 缺失具体缺口不当作学生不合格，补评估后正常通过\n",
  "  ---\n",
  "  duration_ms: 0.53\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 通过但仍有缺口不当作学生不合格，补评估后正常通过\n",
  "ok 472 - 通过但仍有缺口不当作学生不合格，补评估后正常通过\n",
  "  ---\n",
  "  duration_ms: 0.5125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 引用被改写不当作学生不合格，补评估后正常通过\n",
  "ok 473 - 引用被改写不当作学生不合格，补评估后正常通过\n",
  "  ---\n",
  "  duration_ms: 0.329208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 非结构化回复不当作学生不合格，补评估后正常通过\n",
  "ok 474 - 非结构化回复不当作学生不合格，补评估后正常通过\n",
  "  ---\n",
  "  duration_ms: 0.911667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 空回复不当作学生不合格，补评估后正常通过\n",
  "ok 475 - 空回复不当作学生不合格，补评估后正常通过\n",
  "  ---\n",
  "  duration_ms: 0.381834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 补评估仍失败返回503，保留原状态和同请求重试能力，不写入通用提示\n",
  "ok 476 - 补评估仍失败返回503，保留原状态和同请求重试能力，不写入通用提示\n",
  "  ---\n",
  "  duration_ms: 1.060042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 有效评估不增加调用，ready优先于相反的nextStep和聊天话术\n",
  "ok 477 - 有效评估不增加调用，ready优先于相反的nextStep和聊天话术\n",
  "  ---\n",
  "  duration_ms: 0.407209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: incomplete只显示具体缺口，即使话术和nextStep声称通过\n",
  "ok 478 - incomplete只显示具体缺口，即使话术和nextStep声称通过\n",
  "  ---\n",
  "  duration_ms: 0.357209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 后来出现错误时用新的错误判断覆盖早先完整证据\n",
  "ok 479 - 后来出现错误时用新的错误判断覆盖早先完整证据\n",
  "  ---\n",
  "  duration_ms: 0.208792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 保存可复核证据定位与决定，但不把内部评估暴露到页面快照\n",
  "ok 480 - 保存可复核证据定位与决定，但不把内部评估暴露到页面快照\n",
  "  ---\n",
  "  duration_ms: 0.296542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 并发冲突不能单独保存评估或推进\n",
  "ok 481 - 并发冲突不能单独保存评估或推进\n",
  "  ---\n",
  "  duration_ms: 0.181959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 正常评估和协议修复的末尾都重新限定本轮证据，不能从历史或草稿补齐引文\n",
  "ok 482 - 正常评估和协议修复的末尾都重新限定本轮证据，不能从历史或草稿补齐引文\n",
  "  ---\n",
  "  duration_ms: 0.243417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: the student HTTP Adapter preserves the wrong-question list while calling the reusable book\n",
  "ok 483 - the student HTTP Adapter preserves the wrong-question list while calling the reusable book\n",
  "  ---\n",
  "  duration_ms: 1.809584\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: the student HTTP Adapter serves the count-only summary without touching answer rows\n",
  "ok 484 - the student HTTP Adapter serves the count-only summary without touching answer rows\n",
  "  ---\n",
  "  duration_ms: 0.369167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: the student wrong-question Adapter rejects a non-student before reading the book\n",
  "ok 485 - the student wrong-question Adapter rejects a non-student before reading the book\n",
  "  ---\n",
  "  duration_ms: 0.387125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a future Module reads the learner correction book through stable references\n",
  "ok 486 - a future Module reads the learner correction book through stable references\n",
  "  ---\n",
  "  duration_ms: 1.018875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: the correction book summary exposes counts and the next pending ref without answer data\n",
  "ok 487 - the correction book summary exposes counts and the next pending ref without answer data\n",
  "  ---\n",
  "  duration_ms: 0.434541\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: the correction book summary rejects non-student and malformed actor references\n",
  "ok 488 - the correction book summary rejects non-student and malformed actor references\n",
  "  ---\n",
  "  duration_ms: 0.278959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: the correction book rejects non-student and malformed actor references\n",
  "ok 489 - the correction book rejects non-student and malformed actor references\n",
  "  ---\n",
  "  duration_ms: 0.104417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: the correction book closes dependency failures behind one stable error\n",
  "ok 490 - the correction book closes dependency failures behind one stable error\n",
  "  ---\n",
  "  duration_ms: 0.12725\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: the correction book rejects malformed dependency output\n",
  "ok 491 - the correction book rejects malformed dependency output\n",
  "  ---\n",
  "  duration_ms: 0.278417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 35798  - 10/07/2026, 10:43:31 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 35798  - 10/07/2026, 10:43:31 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"variants\",\"traceId\":\"99b84a8c-3738-4a5e-acdf-177d389829ed\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":1,\"outcome\":\"success\"}\n",
  "# [Nest] 35798  - 10/07/2026, 10:43:31 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 35798  - 10/07/2026, 10:43:31 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"0b5b5632-c4ff-4e9c-b86a-d4a40454cfd2\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 35798  - 10/07/2026, 10:43:31 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"26b27b6a-57eb-48cb-963a-6324c9327b84\",\"phase\":\"guide\",\"reason\":\"invalid_json\",\"modelId\":null}\n",
  "# [Nest] 35798  - 10/07/2026, 10:43:31 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 35798  - 10/07/2026, 10:43:31 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"26b27b6a-57eb-48cb-963a-6324c9327b84\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":1,\"outcome\":\"success\"}\n",
  "# [Nest] 35798  - 10/07/2026, 10:43:31 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"98367aa5-9dfa-4628-8582-d9855a615a2a\",\"phase\":\"guide\",\"reason\":\"invalid_json\",\"modelId\":null}\n",
  "# [Nest] 35798  - 10/07/2026, 10:43:31 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 35798  - 10/07/2026, 10:43:31 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"98367aa5-9dfa-4628-8582-d9855a615a2a\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":1,\"outcome\":\"success_text_fallback\"}\n",
  "# Subtest: 辅导后首次生成五题仍保留已识别但尚未映射教材的知识点和提示\n",
  "ok 492 - 辅导后首次生成五题仍保留已识别但尚未映射教材的知识点和提示\n",
  "  ---\n",
  "  duration_ms: 4.088584\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 未开始辅导可读取题目和第一问，但不泄露正确答案与完整解析\n",
  "ok 493 - 未开始辅导可读取题目和第一问，但不泄露正确答案与完整解析\n",
  "  ---\n",
  "  duration_ms: 0.28275\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 越权与直接跳到练习在调用 AI 前失败\n",
  "ok 494 - 越权与直接跳到练习在调用 AI 前失败\n",
  "  ---\n",
  "  duration_ms: 0.493875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 引导到讲解再到练习，重读恢复同一对话，请求重放不重复 AI 或消息\n",
  "ok 495 - 引导到讲解再到练习，重读恢复同一对话，请求重放不重复 AI 或消息\n",
  "  ---\n",
  "  duration_ms: 1.391166\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 旧版本和并发写入不覆盖已经保存的对话\n",
  "ok 496 - 旧版本和并发写入不覆盖已经保存的对话\n",
  "  ---\n",
  "  duration_ms: 0.361166\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 学生思路不足时保持引导阶段，未完成练习不能保存完成反思\n",
  "ok 497 - 学生思路不足时保持引导阶段，未完成练习不能保存完成反思\n",
  "  ---\n",
  "  duration_ms: 1.119875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 五道变式提交后即使有错题也进入反思回顾，并保留待巩固状态\n",
  "ok 498 - 五道变式提交后即使有错题也进入反思回顾，并保留待巩固状态\n",
  "  ---\n",
  "  duration_ms: 1.720458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 未配置指令库时互动辅导使用固定指令和现有模型，对话正文不改变系统指令\n",
  "ok 499 - 未配置指令库时互动辅导使用固定指令和现有模型，对话正文不改变系统指令\n",
  "  ---\n",
  "  duration_ms: 0.726458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 非 JSON 的辅导草稿会先修复为可持久化的阶段回复\n",
  "ok 500 - 非 JSON 的辅导草稿会先修复为可持久化的阶段回复\n",
  "  ---\n",
  "  duration_ms: 1.2495\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 格式修复仍失败时不展示“已进入练习”的假进度\n",
  "ok 501 - 格式修复仍失败时不展示“已进入练习”的假进度\n",
  "  ---\n",
  "  duration_ms: 0.8785\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: collected photo conversations use only their crop and official routes in every stage and collection\n",
  "ok 502 - collected photo conversations use only their crop and official routes in every stage and collection\n",
  "  ---\n",
  "  duration_ms: 22.780167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo collector forwards official-only policy to its existing validated model boundary\n",
  "ok 503 - photo collector forwards official-only policy to its existing validated model boundary\n",
  "  ---\n",
  "  duration_ms: 0.635375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo session authority and uncollected candidates reject natural commands without writes\n",
  "ok 504 - photo session authority and uncollected candidates reject natural commands without writes\n",
  "  ---\n",
  "  duration_ms: 0.523667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: natural practice streams and saves plain speech despite legacy pending JSON\n",
  "ok 505 - natural practice streams and saves plain speech despite legacy pending JSON\n",
  "  ---\n",
  "  duration_ms: 0.701334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: source image is kept for the first learning map and omitted after its complete guide reply\n",
  "ok 506 - source image is kept for the first learning map and omitted after its complete guide reply\n",
  "  ---\n",
  "  duration_ms: 1.035375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: after a learning map, drawing the original parallelogram reattaches the source image\n",
  "ok 507 - after a learning map, drawing the original parallelogram reattaches the source image\n",
  "  ---\n",
  "  duration_ms: 0.913792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: an initial free guide reply does not remove the source image before a learning map exists\n",
  "ok 508 - an initial free guide reply does not remove the source image before a learning map exists\n",
  "  ---\n",
  "  duration_ms: 0.67425\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: long history keeps the latest learning map but sends a bounded coach context\n",
  "ok 509 - long history keeps the latest learning map but sends a bounded coach context\n",
  "  ---\n",
  "  duration_ms: 1.470292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: switching stage keeps partial reply and draft; late completion cannot change stage\n",
  "ok 510 - switching stage keeps partial reply and draft; late completion cannot change stage\n",
  "  ---\n",
  "  duration_ms: 0.705417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: broken stream preserves text; retry reuses student message and retains interrupted reply\n",
  "ok 511 - broken stream preserves text; retry reuses student message and retains interrupted reply\n",
  "  ---\n",
  "  duration_ms: 0.917833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: client cancellation exits even if model stalls indefinitely\n",
  "ok 512 - client cancellation exits even if model stalls indefinitely\n",
  "  ---\n",
  "  duration_ms: 0.837292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: control idempotency binds action, destination and draft\n",
  "ok 513 - control idempotency binds action, destination and draft\n",
  "  ---\n",
  "  duration_ms: 0.435625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: collection failure cannot block chat; retries preserve source/image coverage and identity\n",
  "ok 514 - collection failure cannot block chat; retries preserve source/image coverage and identity\n",
  "  ---\n",
  "  duration_ms: 1.258459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: background validates exact coverage and source quotes, rejects fabricated/partial matches\n",
  "ok 515 - background validates exact coverage and source quotes, rejects fabricated/partial matches\n",
  "  ---\n",
  "  duration_ms: 0.940708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: background collection repairs one invalid model payload without changing its evidence\n",
  "ok 516 - background collection repairs one invalid model payload without changing its evidence\n",
  "  ---\n",
  "  duration_ms: 0.925292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: successful image transcription checkpoints survive later summary failure\n",
  "ok 517 - successful image transcription checkpoints survive later summary failure\n",
  "  ---\n",
  "  duration_ms: 1.100125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: vision conversation routes images and forwards cancellation to the existing stream port\n",
  "ok 518 - vision conversation routes images and forwards cancellation to the existing stream port\n",
  "  ---\n",
  "  duration_ms: 1.163584\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: small model chunks coalesce durable writes while preserving all displayed text\n",
  "ok 519 - small model chunks coalesce durable writes while preserving all displayed text\n",
  "  ---\n",
  "  duration_ms: 1.709125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: malformed, empty and stale-stage commands cannot alter saved state\n",
  "ok 520 - malformed, empty and stale-stage commands cannot alter saved state\n",
  "  ---\n",
  "  duration_ms: 0.768291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: simultaneous duplicate send runs one model; a different active send is rejected\n",
  "ok 521 - simultaneous duplicate send runs one model; a different active send is rejected\n",
  "  ---\n",
  "  duration_ms: 0.43475\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: CAS collision retries without duplicate messages; exhausted writes do not call AI\n",
  "ok 522 - CAS collision retries without duplicate messages; exhausted writes do not call AI\n",
  "  ---\n",
  "  duration_ms: 0.525791\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: empty model reply remains failed and can recover under the same request identity\n",
  "ok 523 - empty model reply remains failed and can recover under the same request identity\n",
  "  ---\n",
  "  duration_ms: 0.316\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: expired streaming lock recovers after restart without manual JSON repair\n",
  "ok 524 - expired streaming lock recovers after restart without manual JSON repair\n",
  "  ---\n",
  "  duration_ms: 0.537542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: collector lease prevents duplicate work; new messages remain pending for a following batch\n",
  "ok 525 - collector lease prevents duplicate work; new messages remain pending for a following batch\n",
  "  ---\n",
  "  duration_ms: 3.397958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: three collection failures stop automatic retries; explicit retry preserves all evidence\n",
  "ok 526 - three collection failures stop automatic retries; explicit retry preserves all evidence\n",
  "  ---\n",
  "  duration_ms: 1.000125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: history includes natural messages and image references without exposing internal receipts\n",
  "ok 527 - history includes natural messages and image references without exposing internal receipts\n",
  "  ---\n",
  "  duration_ms: 0.599417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: long sessions collect in bounded batches and resume an expired worker lease\n",
  "ok 528 - long sessions collect in bounded batches and resume an expired worker lease\n",
  "  ---\n",
  "  duration_ms: 10.730583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: hint-only turn selects narrow guidance without restricting answer grading\n",
  "ok 529 - hint-only turn selects narrow guidance without restricting answer grading\n",
  "  ---\n",
  "  duration_ms: 0.499584\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: accepted current input reaches the final model boundary intact, including retries and images\n",
  "ok 530 - accepted current input reaches the final model boundary intact, including retries and images\n",
  "  ---\n",
  "  duration_ms: 46729.253584\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 36638  - 10/07/2026, 10:43:35 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# Subtest: 错题评估要求分别核验最终答案与等价步骤，不把最终错答归因给每一步\n",
  "ok 531 - 错题评估要求分别核验最终答案与等价步骤，不把最终错答归因给每一步\n",
  "  ---\n",
  "  duration_ms: 1.93725\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 提交答案最后一条数据绑定当前题号题干与原话，不从相似历史题猜测当前题\n",
  "ok 532 - 提交答案最后一条数据绑定当前题号题干与原话，不从相似历史题猜测当前题\n",
  "  ---\n",
  "  duration_ms: 0.254833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 生产评估 explain 附带旧题不应让有效评估整体失败，也不能覆盖当前题\n",
  "ok 533 - 生产评估 explain 附带旧题不应让有效评估整体失败，也不能覆盖当前题\n",
  "  ---\n",
  "  duration_ms: 0.145292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 开放题评估从题干独立判断，不把生成时可能错误的答案当作判分依据\n",
  "ok 534 - 开放题评估从题干独立判断，不把生成时可能错误的答案当作判分依据\n",
  "  ---\n",
  "  duration_ms: 0.174916\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 生产首题含 options 数组时保留完整协议对象（fenced=false）\n",
  "ok 535 - 生产首题含 options 数组时保留完整协议对象（fenced=false）\n",
  "  ---\n",
  "  duration_ms: 0.423417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 生产首题含 options 数组时保留完整协议对象（fenced=true）\n",
  "ok 536 - 生产首题含 options 数组时保留完整协议对象（fenced=true）\n",
  "  ---\n",
  "  duration_ms: 0.170542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 几何图校验失败时修复请求指出图形问题，而不是重复要求 JSON 字段\n",
  "ok 537 - 几何图校验失败时修复请求指出图形问题，而不是重复要求 JSON 字段\n",
  "  ---\n",
  "  duration_ms: 0.390708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 开始动作收到合法 JSON 但只有解释时必须修复出题\n",
  "ok 538 - 开始动作收到合法 JSON 但只有解释时必须修复出题\n",
  "  ---\n",
  "  duration_ms: 0.373375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 换题重复历史题干时给模型明确反馈并修复成新题，保留历史\n",
  "ok 539 - 换题重复历史题干时给模型明确反馈并修复成新题，保留历史\n",
  "  ---\n",
  "  duration_ms: 0.668291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 已有一次独立正确时换题返回选择题必须修复为开放题\n",
  "ok 540 - 已有一次独立正确时换题返回选择题必须修复为开放题\n",
  "  ---\n",
  "  duration_ms: 0.382709\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 换题连续重复时有界失败，不返回重复题或改变历史\n",
  "ok 541 - 换题连续重复时有界失败，不返回重复题或改变历史\n",
  "  ---\n",
  "  duration_ms: 0.305709\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 对话变式保存有效几何图，拒绝缺图和引用不存在的点\n",
  "ok 542 - 对话变式保存有效几何图，拒绝缺图和引用不存在的点\n",
  "  ---\n",
  "  duration_ms: 0.2795\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 进入变式时合法 JSON 漏题目会按当前练习协议修复一次\n",
  "ok 543 - 进入变式时合法 JSON 漏题目会按当前练习协议修复一次\n",
  "  ---\n",
  "  duration_ms: 0.156667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 练习协议连续两次不完整时只修复一次且不写入题目\n",
  "ok 544 - 练习协议连续两次不完整时只修复一次且不写入题目\n",
  "  ---\n",
  "  duration_ms: 0.198708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 字段校验原因进入一次有界修复，正确修复稿保持完整约束\n",
  "ok 545 - 字段校验原因进入一次有界修复，正确修复稿保持完整约束\n",
  "  ---\n",
  "  duration_ms: 0.187667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 两稿不同字段失败保留安全原因码、503与待处理请求，不增加进度或再换模型\n",
  "ok 546 - 两稿不同字段失败保留安全原因码、503与待处理请求，不增加进度或再换模型\n",
  "  ---\n",
  "  duration_ms: 1.25025\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 两稿评估引文不匹配时保留原题和学生待处理作答，不累计评估\n",
  "ok 547 - 两稿评估引文不匹配时保留原题和学生待处理作答，不累计评估\n",
  "  ---\n",
  "  duration_ms: 0.439916\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 选项答案与选项编号约束提供固定原因码且继续拒绝无效值\n",
  "ok 548 - 选项答案与选项编号约束提供固定原因码且继续拒绝无效值\n",
  "  ---\n",
  "  duration_ms: 0.109417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 截断 JSON 修复原因区分语法失败，修复后仍需完整练习校验\n",
  "ok 549 - 截断 JSON 修复原因区分语法失败，修复后仍需完整练习校验\n",
  "  ---\n",
  "  duration_ms: 0.310291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 严格练习整包：初稿嵌套截断且修复稿同坏保留待处理原答案和阶段进度\n",
  "ok 550 - 严格练习整包：初稿嵌套截断且修复稿同坏保留待处理原答案和阶段进度\n",
  "  ---\n",
  "  duration_ms: 0.309458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 严格练习整包：修复稿嵌套截断不能抽取内部评估保留待处理原答案和阶段进度\n",
  "ok 551 - 严格练习整包：修复稿嵌套截断不能抽取内部评估保留待处理原答案和阶段进度\n",
  "  ---\n",
  "  duration_ms: 0.243375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 严格练习整包：完整外层包装不能替代练习整包协议保留待处理原答案和阶段进度\n",
  "ok 552 - 严格练习整包：完整外层包装不能替代练习整包协议保留待处理原答案和阶段进度\n",
  "  ---\n",
  "  duration_ms: 0.346458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 严格练习整包：JSON围栏内部嵌套截断保留待处理原答案和阶段进度\n",
  "ok 553 - 严格练习整包：JSON围栏内部嵌套截断保留待处理原答案和阶段进度\n",
  "  ---\n",
  "  duration_ms: 0.225833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 严格练习整包：完整JSON围栏外仍有额外解释保留待处理原答案和阶段进度\n",
  "ok 554 - 严格练习整包：完整JSON围栏外仍有额外解释保留待处理原答案和阶段进度\n",
  "  ---\n",
  "  duration_ms: 0.17975\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 严格练习整包：初稿嵌套截断只经一次完整合法修复后才写评估\n",
  "ok 555 - 严格练习整包：初稿嵌套截断只经一次完整合法修复后才写评估\n",
  "  ---\n",
  "  duration_ms: 0.888625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 变式判分及费曼实际请求复用反馈核验规则，纯图片转录不混入教学规则\n",
  "ok 556 - 变式判分及费曼实际请求复用反馈核验规则，纯图片转录不混入教学规则\n",
  "  ---\n",
  "  duration_ms: 1.10775\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 流式教学请求只附加一次反馈核验规则（mode=guide）\n",
  "ok 557 - 流式教学请求只附加一次反馈核验规则（mode=guide）\n",
  "  ---\n",
  "  duration_ms: 0.37725\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 流式教学请求只附加一次反馈核验规则（mode=explain）\n",
  "ok 558 - 流式教学请求只附加一次反馈核验规则（mode=explain）\n",
  "  ---\n",
  "  duration_ms: 0.121875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 本题作答完整性：绑定原题和本轮原话，缺步骤及检验使用 unclear 保留同题\n",
  "ok 559 - 本题作答完整性：绑定原题和本轮原话，缺步骤及检验使用 unclear 保留同题\n",
  "  ---\n",
  "  duration_ms: 0.845\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 本题作答完整性：unclear ask 必须有界修复为 explain，不能换题或结束\n",
  "ok 560 - 本题作答完整性：unclear ask 必须有界修复为 explain，不能换题或结束\n",
  "  ---\n",
  "  duration_ms: 0.340666\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 本题作答完整性：unclear finish 必须有界修复为 explain，不能换题或结束\n",
  "ok 561 - 本题作答完整性：unclear finish 必须有界修复为 explain，不能换题或结束\n",
  "  ---\n",
  "  duration_ms: 0.236625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 本题作答完整性：unclear 连续违规只修复一次并保留 pending 原话与原题\n",
  "ok 562 - 本题作答完整性：unclear 连续违规只修复一次并保留 pending 原话与原题\n",
  "  ---\n",
  "  duration_ms: 0.247\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 本题作答完整性：unclear 同键幂等，暂停追问后补齐不追溯首答独立正确（hint=false）\n",
  "ok 563 - 本题作答完整性：unclear 同键幂等，暂停追问后补齐不追溯首答独立正确（hint=false）\n",
  "  ---\n",
  "  duration_ms: 1.743541\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 本题作答完整性：unclear 同键幂等，暂停追问后补齐不追溯首答独立正确（hint=true）\n",
  "ok 564 - 本题作答完整性：unclear 同键幂等，暂停追问后补齐不追溯首答独立正确（hint=true）\n",
  "  ---\n",
  "  duration_ms: 1.148375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 本题作答完整性：unclear 后显式调题保留原反馈且不增加已评估不同题数\n",
  "ok 565 - 本题作答完整性：unclear 后显式调题保留原反馈且不增加已评估不同题数\n",
  "  ---\n",
  "  duration_ms: 0.504792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 本题作答完整性：只要求数值的 correct 仍关闭原题并保持既有计数\n",
  "ok 566 - 本题作答完整性：只要求数值的 correct 仍关闭原题并保持既有计数\n",
  "  ---\n",
  "  duration_ms: 0.267459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 本题作答完整性：只要求数值的 incorrect 仍关闭原题并保持既有计数\n",
  "ok 567 - 本题作答完整性：只要求数值的 incorrect 仍关闭原题并保持既有计数\n",
  "  ---\n",
  "  duration_ms: 0.191917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 暂停未提交的答案会保存草稿，恢复不调用模型也不增加评估\n",
  "ok 568 - 暂停未提交的答案会保存草稿，恢复不调用模型也不增加评估\n",
  "  ---\n",
  "  duration_ms: 0.543292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 用此前原话出题，答案私有，刷新暂停继续不改变变式\n",
  "ok 569 - 用此前原话出题，答案私有，刷新暂停继续不改变变式\n",
  "  ---\n",
  "  duration_ms: 0.438583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 失败保留回答且可重试，同键幂等，旧版本和改写请求拒绝\n",
  "ok 570 - 失败保留回答且可重试，同键幂等，旧版本和改写请求拒绝\n",
  "  ---\n",
  "  duration_ms: 0.580417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 一次答对不能提前结束，连续两题独立答对由后端结束并丢弃下一题\n",
  "ok 571 - 一次答对不能提前结束，连续两题独立答对由后端结束并丢弃下一题\n",
  "  ---\n",
  "  duration_ms: 0.530417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 错误引用及无当前题评估拒绝\n",
  "ok 572 - 错误引用及无当前题评估拒绝\n",
  "  ---\n",
  "  duration_ms: 0.059917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 取消不提交题目，保留可恢复请求\n",
  "ok 573 - 取消不提交题目，保留可恢复请求\n",
  "  ---\n",
  "  duration_ms: 0.097959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 评估失败后可暂停，保留未评估回答，恢复后能重新提交\n",
  "ok 574 - 评估失败后可暂停，保留未评估回答，恢复后能重新提交\n",
  "  ---\n",
  "  duration_ms: 0.415958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 停止规则按不同题计数：三错、五题上限、提示/追问及重试\n",
  "ok 575 - 停止规则按不同题计数：三错、五题上限、提示/追问及重试\n",
  "  ---\n",
  "  duration_ms: 0.081667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 第五题满足两连对优先记通过\n",
  "ok 576 - 第五题满足两连对优先记通过\n",
  "  ---\n",
  "  duration_ms: 0.030417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 模型提前建议结束不能代替后端标准，暂停恢复保留一次正确\n",
  "ok 577 - 模型提前建议结束不能代替后端标准，暂停恢复保留一次正确\n",
  "  ---\n",
  "  duration_ms: 0.568375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 三错或五题后丢弃模型的新题，再开一轮重置计数并保留历史\n",
  "ok 578 - 三错或五题后丢弃模型的新题，再开一轮重置计数并保留历史\n",
  "  ---\n",
  "  duration_ms: 2.503375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 正确作答后的讲解不反向算提示，第一题正确后禁止继续猜选项\n",
  "ok 579 - 正确作答后的讲解不反向算提示，第一题正确后禁止继续猜选项\n",
  "  ---\n",
  "  duration_ms: 0.345917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 同次关键提示后给出的新题答对不算独立正确\n",
  "ok 580 - 同次关键提示后给出的新题答对不算独立正确\n",
  "  ---\n",
  "  duration_ms: 0.254042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 模型漏报首题方法提示时服务端仍不把答对算独立正确\n",
  "ok 581 - 模型漏报首题方法提示时服务端仍不把答对算独立正确\n",
  "  ---\n",
  "  duration_ms: 0.241209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 进入反思调用阶段提示词，保存对话且不修改掌握事实，重试不重复提问\n",
  "ok 582 - 进入反思调用阶段提示词，保存对话且不修改掌握事实，重试不重复提问\n",
  "  ---\n",
  "  duration_ms: 0.230792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 进入变式自动出题，离开暂停，返回恢复同题\n",
  "ok 583 - 进入变式自动出题，离开暂停，返回恢复同题\n",
  "  ---\n",
  "  duration_ms: 0.360708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 费曼切入变式生成失败后可留在当前阶段，不创建空练习\n",
  "ok 584 - 费曼切入变式生成失败后可留在当前阶段，不创建空练习\n",
  "  ---\n",
  "  duration_ms: 0.329083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 调题保留旧题但不评估，失败重试保留原题\n",
  "ok 585 - 调题保留旧题但不评估，失败重试保留原题\n",
  "  ---\n",
  "  duration_ms: 0.308959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 选择题提供结构化选项，答案不泄露，拒绝过期题目提交\n",
  "ok 586 - 选择题提供结构化选项，答案不泄露，拒绝过期题目提交\n",
  "  ---\n",
  "  duration_ms: 0.229208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 新选择题不能缺选项或重复编号，多选可超过四项\n",
  "ok 587 - 新选择题不能缺选项或重复编号，多选可超过四项\n",
  "  ---\n",
  "  duration_ms: 0.074875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 客观题按已保存答案核验，重复提交不重复计数\n",
  "ok 588 - 客观题按已保存答案核验，重复提交不重复计数\n",
  "  ---\n",
  "  duration_ms: 0.420417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 解题图片保存后能恢复且不作为独立作答，重复请求幂等\n",
  "ok 589 - 解题图片保存后能恢复且不作为独立作答，重复请求幂等\n",
  "  ---\n",
  "  duration_ms: 12.656416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 新版普通对话不作为提交，即使模型给评估也不累计作答\n",
  "ok 590 - 新版普通对话不作为提交，即使模型给评估也不累计作答\n",
  "  ---\n",
  "  duration_ms: 0.358792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 37283  - 10/07/2026, 10:43:37 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37283  - 10/07/2026, 10:43:37 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37283  - 10/07/2026, 10:43:37 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37283  - 10/07/2026, 10:43:37 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37283  - 10/07/2026, 10:43:37 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# Subtest: deepseek alone supports image coaching and retains image payload\n",
  "ok 591 - deepseek alone supports image coaching and retains image payload\n",
  "  ---\n",
  "  duration_ms: 37.0155\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: deepseek image coaching uses its configured gateway alias only\n",
  "ok 592 - deepseek image coaching uses its configured gateway alias only\n",
  "  ---\n",
  "  duration_ms: 0.434458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: zhipu alone supports image coaching and retains image payload\n",
  "ok 593 - zhipu alone supports image coaching and retains image payload\n",
  "  ---\n",
  "  duration_ms: 0.7405\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: zhipu image coaching uses its configured gateway alias only\n",
  "ok 594 - zhipu image coaching uses its configured gateway alias only\n",
  "  ---\n",
  "  duration_ms: 0.202833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Zhipu alone supports subsequent text coaching\n",
  "ok 595 - Zhipu alone supports subsequent text coaching\n",
  "  ---\n",
  "  duration_ms: 0.524084\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: missing image model produces actionable configuration error\n",
  "ok 596 - missing image model produces actionable configuration error\n",
  "  ---\n",
  "  duration_ms: 0.3215\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: enabled gateway with no matching alias never falls back to direct provider\n",
  "ok 597 - enabled gateway with no matching alias never falls back to direct provider\n",
  "  ---\n",
  "  duration_ms: 0.145083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 37640  - 10/07/2026, 10:43:39 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"feynman-002\",\"phase\":\"explain\",\"reason\":\"assessment_missing\",\"modelId\":null}\n",
  "# [Nest] 37640  - 10/07/2026, 10:43:39 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37640  - 10/07/2026, 10:43:39 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"feynman-002\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":1,\"outcome\":\"teach_back_assessment_missing\"}\n",
  "# [Nest] 37640  - 10/07/2026, 10:43:39 PM    WARN [StudentUploadedWrongQuestionService] {\"event\":\"wrong_question_coaching_evaluation_failed\",\"wrongQuestionId\":7,\"requestId\":\"feynman-002\",\"version\":1,\"phase\":\"explain\",\"protocolVersion\":\"wrong-question-teachback.v2\"}\n",
  "# [Nest] 37640  - 10/07/2026, 10:43:39 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37640  - 10/07/2026, 10:43:39 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"feynman-003\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 37640  - 10/07/2026, 10:43:39 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37640  - 10/07/2026, 10:43:39 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"feynman-004\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 37640  - 10/07/2026, 10:43:39 PM    WARN [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_guidance_repair\",\"traceId\":\"feynman-005\",\"phase\":\"explain\",\"reason\":\"assessment_quote_source\",\"modelId\":null}\n",
  "# [Nest] 37640  - 10/07/2026, 10:43:39 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37640  - 10/07/2026, 10:43:39 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"feynman-005\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":2,\"outcome\":\"teach_back_assessment_quote_source\"}\n",
  "# [Nest] 37640  - 10/07/2026, 10:43:39 PM    WARN [StudentUploadedWrongQuestionService] {\"event\":\"wrong_question_coaching_evaluation_failed\",\"wrongQuestionId\":7,\"requestId\":\"feynman-005\",\"version\":1,\"phase\":\"explain\",\"protocolVersion\":\"wrong-question-teachback.v2\"}\n",
  "# [Nest] 37640  - 10/07/2026, 10:43:39 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37640  - 10/07/2026, 10:43:39 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"feynman-006\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 37640  - 10/07/2026, 10:43:39 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37640  - 10/07/2026, 10:43:39 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"guidance\",\"traceId\":\"feynman-007\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# Subtest: 费曼复述只说懂了时，即使模型建议通过也不进入练习\n",
  "ok 598 - 费曼复述只说懂了时，即使模型建议通过也不进入练习\n",
  "  ---\n",
  "  duration_ms: 1.660125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 费曼复述缺少可核对的理由证据时，模型的练习建议不能放行\n",
  "ok 599 - 费曼复述缺少可核对的理由证据时，模型的练习建议不能放行\n",
  "  ---\n",
  "  duration_ms: 1.752708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 费曼复述有错误时返回补讲，并指出本次的具体错误\n",
  "ok 600 - 费曼复述有错误时返回补讲，并指出本次的具体错误\n",
  "  ---\n",
  "  duration_ms: 0.450708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 正确的口语做法、理由和自检说明可通过，并在重新读取时保持进度\n",
  "ok 601 - 正确的口语做法、理由和自检说明可通过，并在重新读取时保持进度\n",
  "  ---\n",
  "  duration_ms: 0.793958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 模型引用学生未说过的理由时不能通过\n",
  "ok 602 - 模型引用学生未说过的理由时不能通过\n",
  "  ---\n",
  "  duration_ms: 2.207334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 同次费曼复述可分轮补充，不要求一次背完整段落\n",
  "ok 603 - 同次费曼复述可分轮补充，不要求一次背完整段落\n",
  "  ---\n",
  "  duration_ms: 0.869375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 只报选项时不能用重复的答案充当三项解释证据\n",
  "ok 604 - 只报选项时不能用重复的答案充当三项解释证据\n",
  "  ---\n",
  "  duration_ms: 0.340334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 37694  - 10/07/2026, 10:43:41 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37694  - 10/07/2026, 10:43:41 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"fe8326f6-5ed8-4336-b593-c9fc51f2f85e\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":1,\"outcome\":\"success\"}\n",
  "# [Nest] 37694  - 10/07/2026, 10:43:41 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37694  - 10/07/2026, 10:43:41 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"variants\",\"traceId\":\"e8489212-aebb-4e90-bdbf-e6549d83a3ef\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 37694  - 10/07/2026, 10:43:41 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37694  - 10/07/2026, 10:43:41 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition\",\"traceId\":\"d8c28e49-486c-471c-9f45-fdc82494a02b\",\"attempt\":1,\"modelId\":null,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# Subtest: 无指令库仍可识别并再生成五题，固定协议与学生数据分开传递\n",
  "ok 605 - 无指令库仍可识别并再生成五题，固定协议与学生数据分开传递\n",
  "  ---\n",
  "  duration_ms: 2.233959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 几何示意图格式不安全时丢弃示意图，不阻断错题识别\n",
  "ok 606 - 几何示意图格式不安全时丢弃示意图，不阻断错题识别\n",
  "  ---\n",
  "  duration_ms: 0.26075\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 用户图片经过上传、学习地图、费曼、变式、反思的完整后端流程\n",
  "ok 607 - 用户图片经过上传、学习地图、费曼、变式、反思的完整后端流程 # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.353125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 37773  - 10/07/2026, 10:43:46 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"d77af0a9-30dd-41d7-9197-030db162056e\",\"attempt\":1,\"modelId\":17,\"modelCode\":\"deepseek-flash\",\"elapsedMs\":1}\n",
  "# [Nest] 37773  - 10/07/2026, 10:43:46 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37773  - 10/07/2026, 10:43:46 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"d77af0a9-30dd-41d7-9197-030db162056e\",\"attempt\":1,\"modelId\":17,\"modelCode\":\"deepseek-flash\",\"firstContentMs\":1,\"elapsedMs\":7,\"outcome\":\"success\"}\n",
  "# [Nest] 37773  - 10/07/2026, 10:43:46 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37773  - 10/07/2026, 10:43:46 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# (node:37773) ExperimentalWarning: The MockTimers API is an experimental feature and might change at any time\n",
  "# (Use `node --trace-warnings ...` to show where the warning was created)\n",
  "# Subtest: single-practice explicitly injects the standard student chat service\n",
  "ok 608 - single-practice explicitly injects the standard student chat service\n",
  "  ---\n",
  "  duration_ms: 0.382\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: live DeepSeek Flash configuration reaches the real streamed explanation request\n",
  "ok 609 - live DeepSeek Flash configuration reaches the real streamed explanation request\n",
  "  ---\n",
  "  duration_ms: 35.223666\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question coaching never falls through from a failed gateway alias to direct Flash\n",
  "ok 610 - wrong-question coaching never falls through from a failed gateway alias to direct Flash\n",
  "  ---\n",
  "  duration_ms: 0.63675\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: single-practice reuses the standard student chat completion path\n",
  "ok 611 - single-practice reuses the standard student chat completion path\n",
  "  ---\n",
  "  duration_ms: 0.539666\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question tasks stay on DeepSeek V4.1 Flash while image recognition stays on GLM\n",
  "ok 612 - wrong-question tasks stay on DeepSeek V4.1 Flash while image recognition stays on GLM\n",
  "  ---\n",
  "  duration_ms: 0.478167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a stale V4 Pro connection record still calls V4.1 Flash for wrong-question text work\n",
  "ok 613 - a stale V4 Pro connection record still calls V4.1 Flash for wrong-question text work\n",
  "  ---\n",
  "  duration_ms: 0.284083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Flash uses low reasoning for connection, chat and streaming while retaining image payload\n",
  "ok 614 - Flash uses low reasoning for connection, chat and streaming while retaining image payload\n",
  "  ---\n",
  "  duration_ms: 0.135458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: first-content deadline stops applying after first content and still rejects silent streams\n",
  "ok 615 - first-content deadline stops applying after first content and still rejects silent streams\n",
  "  ---\n",
  "  duration_ms: 2.712208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: current map, discussion, variant and assessment paths each record one model attempt\n",
  "ok 616 - current map, discussion, variant and assessment paths each record one model attempt\n",
  "  ---\n",
  "  duration_ms: 0.879292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 37816  - 10/07/2026, 10:43:48 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# Subtest: monotonic checkpoints retain first content and accumulate saves without message body\n",
  "ok 617 - monotonic checkpoints retain first content and accumulate saves without message body\n",
  "  ---\n",
  "  duration_ms: 0.648042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: client metric validates timing and drops arbitrary content\n",
  "ok 618 - client metric validates timing and drops arbitrary content\n",
  "  ---\n",
  "  duration_ms: 0.438458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: owned question required; stalled metric insertion does not hold response\n",
  "ok 619 - owned question required; stalled metric insertion does not hold response\n",
  "  ---\n",
  "  duration_ms: 0.224292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: model stream completes even while metric insertion is stalled\n",
  "ok 620 - model stream completes even while metric insertion is stalled\n",
  "  ---\n",
  "  duration_ms: 0.342583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo recognition returns its validated card without waiting for model metrics\n",
  "ok 621 - photo recognition returns its validated card without waiting for model metrics\n",
  "  ---\n",
  "  duration_ms: 0.619917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: learning map iterator finishes without waiting for model metrics\n",
  "ok 622 - learning map iterator finishes without waiting for model metrics\n",
  "  ---\n",
  "  duration_ms: 0.300625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: recognition stream finishes without waiting for model metrics\n",
  "ok 623 - recognition stream finishes without waiting for model metrics\n",
  "  ---\n",
  "  duration_ms: 0.341875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: failed photo recognition propagates the original model error despite stalled metrics\n",
  "ok 624 - failed photo recognition propagates the original model error despite stalled metrics\n",
  "  ---\n",
  "  duration_ms: 0.120291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: rejected model metric insertion cannot replace a validated photo card\n",
  "ok 625 - rejected model metric insertion cannot replace a validated photo card\n",
  "  ---\n",
  "  duration_ms: 2.3\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"91f8d03d-cbee-482a-86a3-74ccb51bf7c7\",\"attempt\":1,\"modelId\":1,\"modelCode\":\"fixture\",\"elapsedMs\":0}\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"91f8d03d-cbee-482a-86a3-74ccb51bf7c7\",\"attempt\":1,\"modelId\":1,\"modelCode\":\"fixture\",\"firstContentMs\":0,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"fce868c9-cffb-4fe4-a849-4ff196123598\",\"attempt\":1,\"modelId\":1,\"modelCode\":\"fixture\",\"elapsedMs\":0}\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"fce868c9-cffb-4fe4-a849-4ff196123598\",\"attempt\":1,\"modelId\":1,\"modelCode\":\"fixture\",\"firstContentMs\":0,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"c3bef6de-b38a-4db1-809f-c7b7750b2bbf\",\"attempt\":1,\"modelId\":1,\"modelCode\":\"fixture\",\"elapsedMs\":0}\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"c3bef6de-b38a-4db1-809f-c7b7750b2bbf\",\"attempt\":1,\"modelId\":1,\"modelCode\":\"fixture\",\"firstContentMs\":0,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_first_content\",\"operation\":\"learning_map\",\"traceId\":\"e403b8fc-653e-4e72-9b4e-a26def23bd4c\",\"attempt\":1,\"modelId\":1,\"modelCode\":\"fixture\",\"elapsedMs\":0}\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"learning_map\",\"traceId\":\"e403b8fc-653e-4e72-9b4e-a26def23bd4c\",\"attempt\":1,\"modelId\":1,\"modelCode\":\"fixture\",\"firstContentMs\":0,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 37850  - 10/07/2026, 10:43:50 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# Subtest: 没有学生过程的追问不猜具体错因，错误质疑要求重新核验而不迎合\n",
  "ok 626 - 没有学生过程的追问不猜具体错因，错误质疑要求重新核验而不迎合\n",
  "  ---\n",
  "  duration_ms: 1.713583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 流式反思与JSON追问使用同一数学核验约束，不更改阶段或结束规则\n",
  "ok 627 - 流式反思与JSON追问使用同一数学核验约束，不更改阶段或结束规则\n",
  "  ---\n",
  "  duration_ms: 0.503458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 地图字段结构必须完整，失败不降级为第一问\n",
  "ok 628 - 地图字段结构必须完整，失败不降级为第一问\n",
  "  ---\n",
  "  duration_ms: 0.538041\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 学生选择补绘时，几何学习地图生成并校验受限讲解图，不让模型返回 SVG\n",
  "ok 629 - 学生选择补绘时，几何学习地图生成并校验受限讲解图，不让模型返回 SVG\n",
  "  ---\n",
  "  duration_ms: 0.796291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 非几何学习地图不额外请求讲解图\n",
  "ok 630 - 非几何学习地图不额外请求讲解图\n",
  "  ---\n",
  "  duration_ms: 0.145375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 完整学习地图在生成中先推送可展示内容，完成后才确认完整结构\n",
  "ok 631 - 完整学习地图在生成中先推送可展示内容，完成后才确认完整结构\n",
  "  ---\n",
  "  duration_ms: 0.656083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 变式必要图缺失或无效拒绝，有效图保留\n",
  "ok 632 - 变式必要图缺失或无效拒绝，有效图保留\n",
  "  ---\n",
  "  duration_ms: 0.912958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 几何变式漏图时复用已验证的原题关系骨架\n",
  "ok 633 - 几何变式漏图时复用已验证的原题关系骨架\n",
  "  ---\n",
  "  duration_ms: 0.234042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 几何变式提示提供完整的受限图形协议\n",
  "ok 634 - 几何变式提示提供完整的受限图形协议\n",
  "  ---\n",
  "  duration_ms: 0.205417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 几何图不能把错误坐标标成中点或把不平行线标成平行\n",
  "ok 635 - 几何图不能把错误坐标标成中点或把不平行线标成平行\n",
  "  ---\n",
  "  duration_ms: 0.523417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 排版等价直接通过，语义等价使用完整题目评估\n",
  "ok 636 - 排版等价直接通过，语义等价使用完整题目评估\n",
  "  ---\n",
  "  duration_ms: 0.203083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 指数括号不能错误消除，不确定不能记学生错\n",
  "ok 637 - 指数括号不能错误消除，不确定不能记学生错\n",
  "  ---\n",
  "  duration_ms: 0.102041\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 多选乱序一致，选择题不调用模型\n",
  "ok 638 - 多选乱序一致，选择题不调用模型\n",
  "  ---\n",
  "  duration_ms: 0.129792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 费曼使用已有原话，禁止重述三项\n",
  "ok 639 - 费曼使用已有原话，禁止重述三项\n",
  "  ---\n",
  "  duration_ms: 0.178667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 显示修复双转义换行，不损坏LaTeX命令\n",
  "ok 640 - 显示修复双转义换行，不损坏LaTeX命令\n",
  "  ---\n",
  "  duration_ms: 0.054292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 原题追问采用自由对话并保留上下文，学生原话不能进入系统指令\n",
  "ok 641 - 原题追问采用自由对话并保留上下文，学生原话不能进入系统指令\n",
  "  ---\n",
  "  duration_ms: 0.153\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 原题高效引导不污染费曼阶段，地图仍一次完整呈现\n",
  "ok 642 - 原题高效引导不污染费曼阶段，地图仍一次完整呈现\n",
  "  ---\n",
  "  duration_ms: 0.268875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 追问逐段返回正文，完整回复不要求JSON包装\n",
  "ok 643 - 追问逐段返回正文，完整回复不要求JSON包装\n",
  "  ---\n",
  "  duration_ms: 0.281\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 错题聊天在学生明确要求画图时开放受控图示代码块\n",
  "ok 644 - 错题聊天在学生明确要求画图时开放受控图示代码块\n",
  "  ---\n",
  "  duration_ms: 0.173792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 完整学习地图保留原预算，练习和自由追问使用较小输出预算\n",
  "ok 645 - 完整学习地图保留原预算，练习和自由追问使用较小输出预算\n",
  "  ---\n",
  "  duration_ms: 0.299458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 已结束但公式未闭合的追问仍不算完整回复\n",
  "ok 646 - 已结束但公式未闭合的追问仍不算完整回复\n",
  "  ---\n",
  "  duration_ms: 0.176583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 简单讲解允许省略重复栏目，必要步骤与易错点仍必填\n",
  "ok 647 - 简单讲解允许省略重复栏目，必要步骤与易错点仍必填\n",
  "  ---\n",
  "  duration_ms: 0.292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 流式简单讲解不要求内层标题，但仍拒绝缺失或空白的必要章节\n",
  "ok 648 - 流式简单讲解不要求内层标题，但仍拒绝缺失或空白的必要章节\n",
  "  ---\n",
  "  duration_ms: 0.519875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 原题转录协议要求完整题干，不能被学生步骤字段覆盖\n",
  "ok 649 - 原题转录协议要求完整题干，不能被学生步骤字段覆盖\n",
  "  ---\n",
  "  duration_ms: 0.194417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 正文完成不等待统计数据库写入\n",
  "ok 650 - 正文完成不等待统计数据库写入\n",
  "  ---\n",
  "  duration_ms: 0.244667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 确认、提问和作答都走正常模型对话，不返回固定话术\n",
  "ok 651 - 确认、提问和作答都走正常模型对话，不返回固定话术\n",
  "  ---\n",
  "  duration_ms: 0.518208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 错题本对话在网关开启时复用学生 AI 教练的已映射模型，图片也走同一路由\n",
  "ok 652 - 错题本对话在网关开启时复用学生 AI 教练的已映射模型，图片也走同一路由\n",
  "  ---\n",
  "  duration_ms: 0.319792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 地图保存后重读不重复调用，历史读取不触发AI，越权拒绝\n",
  "ok 653 - 地图保存后重读不重复调用，历史读取不触发AI，越权拒绝\n",
  "  ---\n",
  "  duration_ms: 2.031959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 流式地图只在完整内容到达后保存\n",
  "ok 654 - 流式地图只在完整内容到达后保存\n",
  "  ---\n",
  "  duration_ms: 0.56725\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 学习地图不自动绘图，学生选择补绘时才追加经过校验的讲解图\n",
  "ok 655 - 学习地图不自动绘图，学生选择补绘时才追加经过校验的讲解图\n",
  "  ---\n",
  "  duration_ms: 0.51425\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 一道正确结束本轮，重放不重复提交，不写长期掌握\n",
  "ok 656 - 一道正确结束本轮，重放不重复提交，不写长期掌握\n",
  "  ---\n",
  "  duration_ms: 1.672167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 答错保留反馈，再生成新题，错误历史不覆盖\n",
  "ok 657 - 答错保留反馈，再生成新题，错误历史不覆盖\n",
  "  ---\n",
  "  duration_ms: 0.614792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 过期版本和非当前题拒绝提交\n",
  "ok 658 - 过期版本和非当前题拒绝提交\n",
  "  ---\n",
  "  duration_ms: 0.339417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 地图和追问读取本人档案年级，只投影年级名称且不泄漏档案\n",
  "ok 659 - 地图和追问读取本人档案年级，只投影年级名称且不泄漏档案\n",
  "  ---\n",
  "  duration_ms: 0.467792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question coordination advances only after facts bind the actual row\n",
  "ok 660 - wrong-question coordination advances only after facts bind the actual row\n",
  "  ---\n",
  "  duration_ms: 1.72075\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question coordination replays the same business input and rejects a different one\n",
  "ok 661 - wrong-question coordination replays the same business input and rejects a different one\n",
  "  ---\n",
  "  duration_ms: 0.308625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question coordination rejects a forged pre-facts row ref and skipped phase\n",
  "ok 662 - wrong-question coordination rejects a forged pre-facts row ref and skipped phase\n",
  "  ---\n",
  "  duration_ms: 0.088875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question coordination rejects un-fingerprinted answer and raw receipt fields\n",
  "ok 663 - wrong-question coordination rejects un-fingerprinted answer and raw receipt fields\n",
  "  ---\n",
  "  duration_ms: 0.085291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: canonical correction validates the source fence then delegates grading to LearningUnit\n",
  "ok 664 - canonical correction validates the source fence then delegates grading to LearningUnit\n",
  "  ---\n",
  "  duration_ms: 0.984333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: canonical correction rejects a retired history projection before invoking the sole LearningUnit writer\n",
  "ok 665 - canonical correction rejects a retired history projection before invoking the sole LearningUnit writer\n",
  "  ---\n",
  "  duration_ms: 0.241667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Stage A refuses an uninitialized legacy wrong-question instead of inventing pending/count=1\n",
  "ok 666 - Stage A refuses an uninitialized legacy wrong-question instead of inventing pending/count=1\n",
  "  ---\n",
  "  duration_ms: 0.590583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Related to \\#78: lifecycle source fence follows the approved question and formal knowledge-point links\n",
  "ok 667 - Related to \\#78: lifecycle source fence follows the approved question and formal knowledge-point links\n",
  "  ---\n",
  "  duration_ms: 2.280917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a retired question remains readable from historical wrong-question state but cannot accept another correction\n",
  "ok 668 - a retired question remains readable from historical wrong-question state but cannot accept another correction\n",
  "  ---\n",
  "  duration_ms: 0.185292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: lifecycle receipt rejects a reused idempotency key when its source or state fence differs\n",
  "ok 669 - lifecycle receipt rejects a reused idempotency key when its source or state fence differs\n",
  "  ---\n",
  "  duration_ms: 0.317583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: the Prisma correction-book Adapter hides joins and derives canonical resolved status\n",
  "ok 670 - the Prisma correction-book Adapter hides joins and derives canonical resolved status\n",
  "  ---\n",
  "  duration_ms: 2.361083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: the Prisma correction-book summary keeps the legacy list precedence in one ranked started read\n",
  "ok 671 - the Prisma correction-book summary keeps the legacy list precedence in one ranked started read\n",
  "  ---\n",
  "  duration_ms: 0.361292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: the Prisma correction-book summary falls back to the newest pending row when nothing started\n",
  "ok 672 - the Prisma correction-book summary falls back to the newest pending row when nothing started\n",
  "  ---\n",
  "  duration_ms: 0.138875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 手动 guide → explain 保存输入而不伪造 AI 通过或掌握\n",
  "ok 673 - 手动 guide → explain 保存输入而不伪造 AI 通过或掌握\n",
  "  ---\n",
  "  duration_ms: 1.758708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 手动 explain → practice 保存输入而不伪造 AI 通过或掌握\n",
  "ok 674 - 手动 explain → practice 保存输入而不伪造 AI 通过或掌握\n",
  "  ---\n",
  "  duration_ms: 0.310292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 无须先发送内容，相同请求重放不再次推进\n",
  "ok 675 - 无须先发送内容，相同请求重放不再次推进\n",
  "  ---\n",
  "  duration_ms: 0.567541\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 后续阶段推进后重放旧请求返回当前状态，不回退或跳步\n",
  "ok 676 - 后续阶段推进后重放旧请求返回当前状态，不回退或跳步\n",
  "  ---\n",
  "  duration_ms: 0.554833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 版本或阶段过期、跨学生和并发冲突不能覆盖进度\n",
  "ok 677 - 版本或阶段过期、跨学生和并发冲突不能覆盖进度\n",
  "  ---\n",
  "  duration_ms: 0.219584\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 不能手动从 practice 跳过五题或写完成反思\n",
  "ok 678 - 不能手动从 practice 跳过五题或写完成反思\n",
  "  ---\n",
  "  duration_ms: 0.07125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 不能手动从 review 跳过五题或写完成反思\n",
  "ok 679 - 不能手动从 review 跳过五题或写完成反思\n",
  "  ---\n",
  "  duration_ms: 0.045959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 格式错误与和聊天共用请求号不能写入\n",
  "ok 680 - 格式错误与和聊天共用请求号不能写入\n",
  "  ---\n",
  "  duration_ms: 0.233208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 38043  - 10/07/2026, 10:44:01 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=f4d80ac3-1e21-49dd-94ae-634233f0929b mode=chat provider=ollama modelCode=test stage=request_sent elapsedMs=0\n",
  "# [Nest] 38043  - 10/07/2026, 10:44:01 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=f4d80ac3-1e21-49dd-94ae-634233f0929b mode=chat provider=ollama modelCode=test stage=response_headers elapsedMs=2 status=400\n",
  "# [Nest] 38043  - 10/07/2026, 10:44:01 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 38043  - 10/07/2026, 10:44:01 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=238ac270-0d55-4328-8256-c37fada1103c mode=chat provider=ollama modelCode=test stage=request_sent elapsedMs=0\n",
  "# [Nest] 38043  - 10/07/2026, 10:44:01 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=238ac270-0d55-4328-8256-c37fada1103c mode=chat provider=ollama modelCode=test stage=response_headers elapsedMs=0 status=401\n",
  "# [Nest] 38043  - 10/07/2026, 10:44:01 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 38043  - 10/07/2026, 10:44:01 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=6feab003-efaf-41ab-9950-6269cfbe54f2 mode=chat provider=ollama modelCode=test stage=request_sent elapsedMs=0\n",
  "# [Nest] 38043  - 10/07/2026, 10:44:01 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=6feab003-efaf-41ab-9950-6269cfbe54f2 mode=chat provider=ollama modelCode=test stage=response_headers elapsedMs=1 status=429\n",
  "# [Nest] 38043  - 10/07/2026, 10:44:01 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 38043  - 10/07/2026, 10:44:01 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=93128e56-5239-4bae-b76e-472f1840da67 mode=chat provider=ollama modelCode=test stage=request_sent elapsedMs=0\n",
  "# [Nest] 38043  - 10/07/2026, 10:44:01 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=93128e56-5239-4bae-b76e-472f1840da67 mode=chat provider=ollama modelCode=test stage=response_headers elapsedMs=0 status=502\n",
  "# [Nest] 38043  - 10/07/2026, 10:44:01 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 38043  - 10/07/2026, 10:44:01 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=70973139-e8b7-42b2-8c64-1b7bfe20a49f mode=chat provider=ollama modelCode=test stage=request_sent elapsedMs=0\n",
  "# [Nest] 38043  - 10/07/2026, 10:44:01 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=70973139-e8b7-42b2-8c64-1b7bfe20a49f mode=chat provider=ollama modelCode=test stage=response_headers elapsedMs=1 status=200\n",
  "# [Nest] 38043  - 10/07/2026, 10:44:01 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 38043  - 10/07/2026, 10:44:01 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=991f3266-da0a-439c-a34d-060ceef693d9 mode=chat provider=ollama modelCode=test stage=request_sent elapsedMs=0\n",
  "# [Nest] 38043  - 10/07/2026, 10:44:01 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=991f3266-da0a-439c-a34d-060ceef693d9 mode=chat provider=ollama modelCode=test stage=response_headers elapsedMs=0 status=200\n",
  "# [Nest] 38043  - 10/07/2026, 10:44:01 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 38043  - 10/07/2026, 10:44:01 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=5d3bc0a9-0e5c-42bf-a895-792733ded39e mode=chat provider=ollama modelCode=test stage=request_sent elapsedMs=0\n",
  "# [Nest] 38043  - 10/07/2026, 10:44:01 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=5d3bc0a9-0e5c-42bf-a895-792733ded39e mode=chat provider=ollama modelCode=test stage=response_headers elapsedMs=0 status=200\n",
  "# [Nest] 38043  - 10/07/2026, 10:44:01 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 38043  - 10/07/2026, 10:44:01 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=877c0ebc-d300-4541-ac3f-6e997df51c93 mode=chat provider=ollama modelCode=test stage=request_sent elapsedMs=0\n",
  "# [Nest] 38043  - 10/07/2026, 10:44:01 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=877c0ebc-d300-4541-ac3f-6e997df51c93 mode=chat provider=ollama modelCode=test stage=response_headers elapsedMs=0 status=200\n",
  "# [Nest] 38043  - 10/07/2026, 10:44:01 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# Subtest: single variant preserves safe failure category: HTTP 400 \n",
  "ok 681 - single variant preserves safe failure category: HTTP 400 \n",
  "  ---\n",
  "  duration_ms: 3.068584\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: single variant preserves safe failure category: HTTP 401 \n",
  "ok 682 - single variant preserves safe failure category: HTTP 401 \n",
  "  ---\n",
  "  duration_ms: 0.485916\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: single variant preserves safe failure category: HTTP 429 \n",
  "ok 683 - single variant preserves safe failure category: HTTP 429 \n",
  "  ---\n",
  "  duration_ms: 0.598\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: single variant preserves safe failure category: HTTP 502 \n",
  "ok 684 - single variant preserves safe failure category: HTTP 502 \n",
  "  ---\n",
  "  duration_ms: 0.419209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: single variant preserves safe failure category: HTTP 200 html\n",
  "ok 685 - single variant preserves safe failure category: HTTP 200 html\n",
  "  ---\n",
  "  duration_ms: 0.931958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: single variant preserves safe failure category: HTTP 200 sse\n",
  "ok 686 - single variant preserves safe failure category: HTTP 200 sse\n",
  "  ---\n",
  "  duration_ms: 0.348083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: single variant preserves safe failure category: HTTP 200 json\n",
  "ok 687 - single variant preserves safe failure category: HTTP 200 json\n",
  "  ---\n",
  "  duration_ms: 0.226959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: single variant preserves safe failure category: HTTP 200 empty\n",
  "ok 688 - single variant preserves safe failure category: HTTP 200 empty\n",
  "  ---\n",
  "  duration_ms: 0.195875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: unfinished title is visible before the rest of the JSON arrives\n",
  "ok 689 - unfinished title is visible before the rest of the JSON arrives\n",
  "  ---\n",
  "  duration_ms: 0.609375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: all chunk boundaries preserve JSON escapes and do not expose nested or unknown fields\n",
  "ok 690 - all chunk boundaries preserve JSON escapes and do not expose nested or unknown fields\n",
  "  ---\n",
  "  duration_ms: 0.387834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: split unicode escapes, surrogate pairs and fenced JSON stay display-safe\n",
  "ok 691 - split unicode escapes, surrogate pairs and fenced JSON stay display-safe\n",
  "  ---\n",
  "  duration_ms: 0.120334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 核对卡编辑、补齐、保存和失败恢复经过真实 PostgreSQL\n",
  "ok 692 - 核对卡编辑、补齐、保存和失败恢复经过真实 PostgreSQL # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.316875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: the common learning Interface delegates legacy commands without rewriting request identity\n",
  "ok 693 - the common learning Interface delegates legacy commands without rewriting request identity\n",
  "  ---\n",
  "  duration_ms: 0.895708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a resolved photo target rejects legacy conversation writes before touching its Adapter\n",
  "ok 694 - a resolved photo target rejects legacy conversation writes before touching its Adapter\n",
  "  ---\n",
  "  duration_ms: 0.258\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: PostgreSQL: 上传到辅导跨连接恢复原图、隔离权限、旧题补图、过期与并发确认\n",
  "ok 695 - PostgreSQL: 上传到辅导跨连接恢复原图、隔离权限、旧题补图、过期与并发确认 # SKIP\n",
  "  ---\n",
  "  duration_ms: 0.306125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 原图在普通识别清理临时文件后仍可恢复，且只允许题目本人读取\n",
  "ok 696 - 原图在普通识别清理临时文件后仍可恢复，且只允许题目本人读取\n",
  "  ---\n",
  "  duration_ms: 5.340125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 原图在流式识别清理临时文件后仍可恢复，且只允许题目本人读取\n",
  "ok 697 - 原图在流式识别清理临时文件后仍可恢复，且只允许题目本人读取\n",
  "  ---\n",
  "  duration_ms: 1.530791\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 38288  - 10/07/2026, 10:44:12 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 38288  - 10/07/2026, 10:44:12 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 38288  - 10/07/2026, 10:44:12 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 38288  - 10/07/2026, 10:44:12 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 38288  - 10/07/2026, 10:44:12 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 38288  - 10/07/2026, 10:44:12 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 38288  - 10/07/2026, 10:44:12 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# [Nest] 38288  - 10/07/2026, 10:44:12 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED\n",
  "# Subtest: 阶段提问的非法 JSON 有一次格式修复机会，仍保留上下文\n",
  "ok 698 - 阶段提问的非法 JSON 有一次格式修复机会，仍保留上下文\n",
  "  ---\n",
  "  duration_ms: 1.719458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 连续非法 JSON 有界失败，阶段对话不再误报重新上传错题卡\n",
  "ok 699 - 连续非法 JSON 有界失败，阶段对话不再误报重新上传错题卡\n",
  "  ---\n",
  "  duration_ms: 0.487625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 合法 JSON 缺少 reply 不伪造回复\n",
  "ok 700 - 合法 JSON 缺少 reply 不伪造回复\n",
  "  ---\n",
  "  duration_ms: 0.153209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 有效阶段回复不额外调用模型\n",
  "ok 701 - 有效阶段回复不额外调用模型\n",
  "  ---\n",
  "  duration_ms: 0.347375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTML 上游错误保持接口分类，不进行格式修复\n",
  "ok 702 - HTML 上游错误保持接口分类，不进行格式修复\n",
  "  ---\n",
  "  duration_ms: 0.261625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 格式修复失败后停止，不再换模型叠加请求\n",
  "ok 703 - 格式修复失败后停止，不再换模型叠加请求\n",
  "  ---\n",
  "  duration_ms: 0.388083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 真实阶段入口经过 JSON 解析：修复成功只保存一次\n",
  "ok 704 - 真实阶段入口经过 JSON 解析：修复成功只保存一次\n",
  "  ---\n",
  "  duration_ms: 1.411834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 真实阶段入口经过 JSON 解析：修复失败不改变状态\n",
  "ok 705 - 真实阶段入口经过 JSON 解析：修复失败不改变状态\n",
  "  ---\n",
  "  duration_ms: 0.4315\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: \\#538: 上传错题五题训练的判分忽略 LaTeX 包裹与大小写，且不删小数点、不压上标\n",
  "ok 706 - \\#538: 上传错题五题训练的判分忽略 LaTeX 包裹与大小写，且不删小数点、不压上标\n",
  "  ---\n",
  "  duration_ms: 1.095666\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: \\#538: 上传错题五题训练将全角小数和半角小数判为同一答案\n",
  "ok 707 - \\#538: 上传错题五题训练将全角小数和半角小数判为同一答案\n",
  "  ---\n",
  "  duration_ms: 0.194125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrongbook eval rejects transport, persistence and unsupported scoring evidence\n",
  "ok 708 - wrongbook eval rejects transport, persistence and unsupported scoring evidence\n",
  "  ---\n",
  "  duration_ms: 171.629334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 38393  - 10/07/2026, 10:44:18 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters\n",
  "# Subtest: student edits private knowledge tags and refreshes without changing another owner of the same question\n",
  "ok 709 - student edits private knowledge tags and refreshes without changing another owner of the same question\n",
  "  ---\n",
  "  duration_ms: 560.670917\n",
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
  "# duration_ms 123316.965916\n"
]
````
<!-- END JSON LINES .runtime/local-ci/20261007-224138-92217/backend-student-learning.log -->

</details>

<details>
<summary>.runtime/local-ci/20261007-224138-92217/configuration.log（58761 bytes）</summary>

<!-- BEGIN RAW .runtime/local-ci/20261007-224138-92217/configuration.log -->
````text
TAP version 13
# Subtest: requires evidence, not a generic completed comment
ok 1 - requires evidence, not a generic completed comment
  ---
  duration_ms: 0.64475
  type: 'test'
  ...
# Subtest: accepts exact approved record with real path evidence
ok 2 - accepts exact approved record with real path evidence
  ---
  duration_ms: 0.369333
  type: 'test'
  ...
# Subtest: rejects body/title changes and edited record after approval
ok 3 - rejects body/title changes and edited record after approval
  ---
  duration_ms: 0.116583
  type: 'test'
  ...
# Subtest: rejects unauthorized, bot, old SHA, wrong evidence ID and ambiguous confirmations
ok 4 - rejects unauthorized, bot, old SHA, wrong evidence ID and ambiguous confirmations
  ---
  duration_ms: 0.708
  type: 'test'
  ...
# Subtest: latest malformed or null record cannot fall back to old approval
ok 5 - latest malformed or null record cannot fall back to old approval
  ---
  duration_ms: 0.144125
  type: 'test'
  ...
# Subtest: rejects failed/skipped tests, remaining work and mock-only functional checks
ok 6 - rejects failed/skipped tests, remaining work and mock-only functional checks
  ---
  duration_ms: 0.12975
  type: 'test'
  ...
# Subtest: rejects local file evidence and self/cyclic immediate parent
ok 7 - rejects local file evidence and self/cyclic immediate parent
  ---
  duration_ms: 0.093917
  type: 'test'
  ...
# Subtest: cancellation requires reason, fresh human approval and not_planned closure
ok 8 - cancellation requires reason, fresh human approval and not_planned closure
  ---
  duration_ms: 0.0605
  type: 'test'
  ...
# Subtest: missing evidence reopens and always records a reason
ok 9 - missing evidence reopens and always records a reason
  ---
  duration_ms: 0.461167
  type: 'test'
  ...
# Subtest: failed trusted CI reopens even with human approval
ok 10 - failed trusted CI reopens even with human approval
  ---
  duration_ms: 0.322625
  type: 'test'
  ...
# Subtest: successful closure audits and updates parent once; duplicate delivery is idempotent
ok 11 - successful closure audits and updates parent once; duplicate delivery is idempotent
  ---
  duration_ms: 0.196958
  type: 'test'
  ...
# Subtest: read-only preflight provides body hash without any mutations
ok 12 - read-only preflight provides body hash without any mutations
  ---
  duration_ms: 0.048917
  type: 'test'
  ...
# Subtest: already reopened issue never gets closed automatically
ok 13 - already reopened issue never gets closed automatically
  ---
  duration_ms: 0.038125
  type: 'test'
  ...
# Subtest: concurrent record replacement invalidates the original verification
ok 14 - concurrent record replacement invalidates the original verification
  ---
  duration_ms: 0.073042
  type: 'test'
  ...
# Subtest: PR numbers are ignored
ok 15 - PR numbers are ignored
  ---
  duration_ms: 0.034875
  type: 'test'
  ...
# Subtest: only explicit checklists, including checked and same-repo links
ok 16 - only explicit checklists, including checked and same-repo links
  ---
  duration_ms: 0.858167
  type: 'test'
  ...
# Subtest: discovers reverse parent from maintainer comments even if child omitted parents
ok 17 - discovers reverse parent from maintainer comments even if child omitted parents
  ---
  duration_ms: 0.467125
  type: 'test'
  ...
# Subtest: ignores outsider comments and checklist PR references
ok 18 - ignores outsider comments and checklist PR references
  ---
  duration_ms: 0.503959
  type: 'test'
  ...
# Subtest: native parent and descendants work without any Markdown
ok 19 - native parent and descendants work without any Markdown
  ---
  duration_ms: 0.257208
  type: 'test'
  ...
# Subtest: checked checkbox cannot replace actual state or acceptance
ok 20 - checked checkbox cannot replace actual state or acceptance
  ---
  duration_ms: 0.3725
  type: 'test'
  ...
# Subtest: valid acceptance and actual gate audit count as completed; body edits revoke it
ok 21 - valid acceptance and actual gate audit count as completed; body edits revoke it
  ---
  duration_ms: 0.506834
  type: 'test'
  ...
# Subtest: human text impersonating audit is not trusted
ok 22 - human text impersonating audit is not trusted
  ---
  duration_ms: 0.157375
  type: 'test'
  ...
# Subtest: reopened child reopens completed parent and refreshes single map comment
ok 23 - reopened child reopens completed parent and refreshes single map comment
  ---
  duration_ms: 0.481416
  type: 'test'
  ...
# Subtest: cancelled parent is not reopened as if delivered
ok 24 - cancelled parent is not reopened as if delivered
  ---
  duration_ms: 0.245334
  type: 'test'
  ...
# Subtest: cycles and cross-repository native children fail instead of silently completing
ok 25 - cycles and cross-repository native children fail instead of silently completing
  ---
  duration_ms: 0.653125
  type: 'test'
  ...
# Subtest: closed parent with its own approval is rejected for unfinished child
ok 26 - closed parent with its own approval is rejected for unfinished child
  ---
  duration_ms: 0.387
  type: 'test'
  ...
# Subtest: graph API failure cannot accept a closed issue
ok 27 - graph API failure cannot accept a closed issue
  ---
  duration_ms: 0.161875
  type: 'test'
  ...
# Subtest: read-only map preflight never edits parent or child
ok 28 - read-only map preflight never edits parent or child
  ---
  duration_ms: 0.109333
  type: 'test'
  ...
# Subtest: removing a legacy task list clears stale map instead of retaining old blockers
ok 29 - removing a legacy task list clears stale map instead of retaining old blockers
  ---
  duration_ms: 0.214916
  type: 'test'
  ...
1..29
# tests 29
# suites 0
# pass 29
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 41.417833
TAP version 13
# Subtest: CI binds success to a clean commit and fails closed after a failed rerun
ok 1 - CI binds success to a clean commit and fails closed after a failed rerun
  ---
  duration_ms: 32339.832875
  type: 'test'
  ...
# Subtest: composite deployment action delegates to the shared trusted-proof gate
ok 2 - composite deployment action delegates to the shared trusted-proof gate
  ---
  duration_ms: 0.521167
  type: 'test'
  ...
# Subtest: coverage binds the real Git diff, components and tested tree
ok 3 - coverage binds the real Git diff, components and tested tree
  ---
  duration_ms: 748.157584
  type: 'test'
  ...
# Subtest: Codex hook blocks full CI before execution across worktrees
ok 4 - Codex hook blocks full CI before execution across worktrees
  ---
  duration_ms: 1906.61975
  type: 'test'
  ...
# Subtest: dependency cache reuses unchanged installs and invalidates changed or missing locks
ok 5 - dependency cache reuses unchanged installs and invalidates changed or missing locks
  ---
  duration_ms: 839.925959
  type: 'test'
  ...
# Subtest: textbook changes select a nonempty textbook suite while shared services retain backend coverage
ok 6 - textbook changes select a nonempty textbook suite while shared services retain backend coverage
  ---
  duration_ms: 107.971
  type: 'test'
  ...
# Subtest: photo and wrongbook changes select their business chain, not whole components
ok 7 - photo and wrongbook changes select their business chain, not whole components
  ---
  duration_ms: 0.163584
  type: 'test'
  ...
# Subtest: photo and wrongbook UI changes always retain the voice browser regression gate
ok 8 - photo and wrongbook UI changes always retain the voice browser regression gate
  ---
  duration_ms: 3.725458
  type: 'test'
  ...
# Subtest: module includes database, shared contracts and browser cases but excludes unrelated suites
ok 9 - module includes database, shared contracts and browser cases but excludes unrelated suites
  ---
  duration_ms: 2.706
  type: 'test'
  ...
# Subtest: supervisor selects module files, preserves builds and clears external selection
ok 10 - supervisor selects module files, preserves builds and clears external selection
  ---
  duration_ms: 0.229291
  type: 'test'
  ...
# Subtest: isolated PostgreSQL runner only appends learning-report e2e for a selected report suite
ok 11 - isolated PostgreSQL runner only appends learning-report e2e for a selected report suite
  ---
  duration_ms: 0.437458
  type: 'test'
  ...
# Subtest: module coverage cannot certify another module or the whole component
ok 12 - module coverage cannot certify another module or the whole component
  ---
  duration_ms: 126.398958
  type: 'test'
  ...
# Subtest: shared policy stops old worktrees from rerunning a whole component for module-only edits
ok 13 - shared policy stops old worktrees from rerunning a whole component for module-only edits
  ---
  duration_ms: 0.146916
  type: 'test'
  ...
# Subtest: real component runners execute only selected files and reject empty or failed selections
ok 14 - real component runners execute only selected files and reject empty or failed selections
  ---
  duration_ms: 497.169333
  type: 'test'
  ...
# Subtest: core learning runner and its regression tests belong to config CI
ok 15 - core learning runner and its regression tests belong to config CI
  ---
  duration_ms: 1.330166
  type: 'test'
  ...
# Subtest: quality tools stay in config while runtime and unknown changes retain their actual scope
ok 16 - quality tools stay in config while runtime and unknown changes retain their actual scope
  ---
  duration_ms: 1.970459
  type: 'test'
  ...
# Subtest: read-aloud exception allows only one version literal and retains every other byte
ok 17 - read-aloud exception allows only one version literal and retains every other byte
  ---
  duration_ms: 0.620875
  type: 'test'
  ...
# Subtest: planner verifies the complete working tree diff against the real baseline
ok 18 - planner verifies the complete working tree diff against the real baseline
  ---
  duration_ms: 455.641041
  type: 'test'
  ...
# Subtest: documentation and CI configuration avoid business regression
ok 19 - documentation and CI configuration avoid business regression
  ---
  duration_ms: 0.301042
  type: 'test'
  ...
# Subtest: fixed English visual evidence is documentation without exempting unknown files or runtime edits
ok 20 - fixed English visual evidence is documentation without exempting unknown files or runtime edits
  ---
  duration_ms: 0.248125
  type: 'test'
  ...
# Subtest: \#984 textbook review evidence allows only the committed redacted readback and screenshots
ok 21 - \#984 textbook review evidence allows only the committed redacted readback and screenshots
  ---
  duration_ms: 0.460083
  type: 'test'
  ...
# Subtest: health compatibility and staging status tests use config checks without weakening deployment scope
ok 22 - health compatibility and staging status tests use config checks without weakening deployment scope
  ---
  duration_ms: 0.153375
  type: 'test'
  ...
# Subtest: report storage runtime config is critical; named database runners execute backend checks
ok 23 - report storage runtime config is critical; named database runners execute backend checks
  ---
  duration_ms: 0.813125
  type: 'test'
  ...
# Subtest: isolated component changes select the component gate
ok 24 - isolated component changes select the component gate
  ---
  duration_ms: 0.507667
  type: 'test'
  ...
# Subtest: diagram prompt-only changes select the constrained prompt gate
ok 25 - diagram prompt-only changes select the constrained prompt gate
  ---
  duration_ms: 0.165334
  type: 'test'
  ...
# Subtest: vocabulary changes select the affected component gate
ok 26 - vocabulary changes select the affected component gate
  ---
  duration_ms: 0.597208
  type: 'test'
  ...
# Subtest: \#650 partial exception matches only reviewed contents and rejects widened scope
ok 27 - \#650 partial exception matches only reviewed contents and rejects widened scope
  ---
  duration_ms: 149.431333
  type: 'test'
  ...
# Subtest: textbook ingestion maps only textbook scripts, tests and its selected-test runner to textbook plus config CI
ok 28 - textbook ingestion maps only textbook scripts, tests and its selected-test runner to textbook plus config CI
  ---
  duration_ms: 0.2775
  type: 'test'
  ...
# Subtest: shared, schema and dependency changes select components; unknown paths block
ok 29 - shared, schema and dependency changes select components; unknown paths block
  ---
  duration_ms: 0.13525
  type: 'test'
  ...
# Subtest: frontend archive release and its regression test select config without exempting adjacent deployment files
ok 30 - frontend archive release and its regression test select config without exempting adjacent deployment files
  ---
  duration_ms: 0.034792
  type: 'test'
  ...
# Subtest: reviewed release probe scripts select configuration without widening unknown deployment files
ok 31 - reviewed release probe scripts select configuration without widening unknown deployment files
  ---
  duration_ms: 0.034375
  type: 'test'
  ...
# Subtest: fixed Grade 7 math review rollback scripts retain textbook and release-config coverage
ok 32 - fixed Grade 7 math review rollback scripts retain textbook and release-config coverage
  ---
  duration_ms: 0.036125
  type: 'test'
  ...
# Subtest: diagram exception checks literal contents, never trusts the service path
ok 33 - diagram exception checks literal contents, never trusts the service path
  ---
  duration_ms: 0.28
  type: 'test'
  ...
# Subtest: reviewed chat lifecycle module uses frontend gate without exempting shared contracts
ok 34 - reviewed chat lifecycle module uses frontend gate without exempting shared contracts
  ---
  duration_ms: 0.043166
  type: 'test'
  ...
# Subtest: actual diagram sources narrow only named literals and preserve surrounding instructions
ok 35 - actual diagram sources narrow only named literals and preserve surrounding instructions
  ---
  duration_ms: 1.562625
  type: 'test'
  ...
# Subtest: planner validates prompt changes against Git, including untracked and deleted services
ok 36 - planner validates prompt changes against Git, including untracked and deleted services
  ---
  duration_ms: 482.414083
  type: 'test'
  ...
# Subtest: ordinary student, API, router and backend feature changes stay component-scoped
ok 37 - ordinary student, API, router and backend feature changes stay component-scoped
  ---
  duration_ms: 0.118958
  type: 'test'
  ...
# Subtest: security and nested public contracts retain affected component gates
ok 38 - security and nested public contracts retain affected component gates
  ---
  duration_ms: 0.057458
  type: 'test'
  ...
# Subtest: RBAC services, controllers and DTOs require backend and frontend CI
ok 39 - RBAC services, controllers and DTOs require backend and frontend CI
  ---
  duration_ms: 0.03425
  type: 'test'
  ...
# Subtest: \#911 exact reviewed before/after trees select partial and reject drift or extra critical files
ok 40 - \#911 exact reviewed before/after trees select partial and reject drift or extra critical files
  ---
  duration_ms: 1784.447292
  type: 'test'
  ...
# Subtest: Pi container and staging configuration require backend and config checks
ok 41 - Pi container and staging configuration require backend and config checks
  ---
  duration_ms: 0.116083
  type: 'test'
  ...
# Subtest: only versioned Unit 1 final media is registered as frontend impact
ok 42 - only versioned Unit 1 final media is registered as frontend impact
  ---
  duration_ms: 0.077125
  type: 'test'
  ...
# Subtest: photo reference integration narrows only exact additions in shared entrypoints
ok 43 - photo reference integration narrows only exact additions in shared entrypoints
  ---
  duration_ms: 0.110291
  type: 'test'
  ...
# Subtest: shared hook verifies the pushing worktree and reuses its partial proof
ok 44 - shared hook verifies the pushing worktree and reuses its partial proof
  ---
  duration_ms: 1499.589042
  type: 'test'
  ...
# Subtest: pre-push stops before unverified full CI and only starts an eligible partial plan
ok 45 - pre-push stops before unverified full CI and only starts an eligible partial plan
  ---
  duration_ms: 721.346209
  type: 'test'
  ...
# Subtest: a database migration without a verified baseline plans backend partial CI
ok 46 - a database migration without a verified baseline plans backend partial CI
  ---
  duration_ms: 1150.0435
  type: 'test'
  ...
# Subtest: reuse full local evidence across worktrees and equal trees without remote status
ok 47 - reuse full local evidence across worktrees and equal trees without remote status
  ---
  duration_ms: 5262.678166
  type: 'test'
  ...
# Subtest: task branch uses its local main ancestor without rechecking older migrations
ok 48 - task branch uses its local main ancestor without rechecking older migrations
  ---
  duration_ms: 597.101
  type: 'test'
  ...
# Subtest: release protection audit validates tag coverage, bypasses, reviewers and deployment sources
ok 49 - release protection audit validates tag coverage, bypasses, reviewers and deployment sources
  ---
  duration_ms: 6503.225375
  type: 'test'
  ...
# Subtest: different work directories serialize and release the shared lock
ok 50 - different work directories serialize and release the shared lock
  ---
  duration_ms: 1017.6675
  type: 'test'
  ...
# Subtest: cancellation reaps the worker before admitting the next run
ok 51 - cancellation reaps the worker before admitting the next run
  ---
  duration_ms: 110.499917
  type: 'test'
  ...
# Subtest: Ctrl+C reaps the worker and releases the lock
ok 52 - Ctrl+C reaps the worker and releases the lock
  ---
  duration_ms: 55.801292
  type: 'test'
  ...
# Subtest: cancellation reaps a descendant that ignores TERM before releasing the lock
ok 53 - cancellation reaps a descendant that ignores TERM before releasing the lock
  ---
  duration_ms: 2421.570375
  type: 'test'
  ...
# Subtest: failed workers release the lock for a later run
ok 54 - failed workers release the lock for a later run
  ---
  duration_ms: 95.63375
  type: 'test'
  ...
# Subtest: cancellation revokes a pending local-ci success credential
ok 55 - cancellation revokes a pending local-ci success credential
  ---
  duration_ms: 57.486
  type: 'test'
  ...
# Subtest: a stale lock is retained instead of starting another heavy run
ok 56 - a stale lock is retained instead of starting another heavy run
  ---
  duration_ms: 86.667625
  type: 'test'
  ...
# Subtest: configuration checks use their own serial queue; mixed business checks still wait
ok 57 - configuration checks use their own serial queue; mixed business checks still wait
  ---
  duration_ms: 673.522166
  type: 'test'
  ...
# Subtest: trusted proof is bound to repository, SHA, tree, scope, runner and expiry
ok 58 - trusted proof is bound to repository, SHA, tree, scope, runner and expiry
  ---
  duration_ms: 4.439959
  type: 'test'
  ...
# Subtest: deployment rejects a self-reported local-ci success without trusted proof
ok 59 - deployment rejects a self-reported local-ci success without trusted proof
  ---
  duration_ms: 1647.410833
  type: 'test'
  ...
# Subtest: read-aloud proof requires explicit signer scope permission and retains signature binding
ok 60 - read-aloud proof requires explicit signer scope permission and retains signature binding
  ---
  duration_ms: 1.344
  type: 'test'
  ...
# Subtest: PR creation publishes and verifies CI before creating the PR
ok 61 - PR creation publishes and verifies CI before creating the PR
  ---
  duration_ms: 2262.278042
  type: 'test'
  ...
# Subtest: main, head or CI proof changes during review stop creation before push or publication
ok 62 - main, head or CI proof changes during review stop creation before push or publication
  ---
  duration_ms: 1275.775459
  type: 'test'
  ...
# Subtest: failed CI, push, signing or verification cannot create or merge a PR
ok 63 - failed CI, push, signing or verification cannot create or merge a PR
  ---
  duration_ms: 5162.881959
  type: 'test'
  ...
# Subtest: merge checks the PR identity, current main and pins the tested head
ok 64 - merge checks the PR identity, current main and pins the tested head
  ---
  duration_ms: 2356.061667
  type: 'test'
  ...
# Subtest: staging status succeeds only when the isolated database and all HTTP endpoints are ready
ok 65 - staging status succeeds only when the isolated database and all HTTP endpoints are ready
  ---
  duration_ms: 27.550958
  type: 'test'
  ...
# Subtest: staging status reports every service and fails when backend is unavailable
ok 66 - staging status reports every service and fails when backend is unavailable
  ---
  duration_ms: 18.28375
  type: 'test'
  ...
# Subtest: staging status reports every service and fails when frontend is unavailable
ok 67 - staging status reports every service and fails when frontend is unavailable
  ---
  duration_ms: 20.338833
  type: 'test'
  ...
# Subtest: staging status reports every service and fails when ocr is unavailable
ok 68 - staging status reports every service and fails when ocr is unavailable
  ---
  duration_ms: 22.855792
  type: 'test'
  ...
# Subtest: staging status checks the named database and still reports HTTP status when its query fails
ok 69 - staging status checks the named database and still reports HTTP status when its query fails
  ---
  duration_ms: 22.507542
  type: 'test'
  ...
# Subtest: staging status fails after reporting every component when the whole environment is stopped
ok 70 - staging status fails after reporting every component when the whole environment is stopped
  ---
  duration_ms: 15.421917
  type: 'test'
  ...
# Subtest: staging status preserves provenance failure and still reports every component
ok 71 - staging status preserves provenance failure and still reports every component
  ---
  duration_ms: 16.19275
  type: 'test'
  ...
# Subtest: staging status preserves lease failure and still reports every component
ok 72 - staging status preserves lease failure and still reports every component
  ---
  duration_ms: 13.161625
  type: 'test'
  ...
# Subtest: staging status retains isolated instance port overrides
ok 73 - staging status retains isolated instance port overrides
  ---
  duration_ms: 19.914875
  type: 'test'
  ...
# Subtest: staging status aggregates managed gateway ready state without deployment
ok 74 - staging status aggregates managed gateway ready state without deployment
  ---
  duration_ms: 22.787917
  type: 'test'
  ...
# Subtest: staging status aggregates managed gateway unavailable state without deployment
ok 75 - staging status aggregates managed gateway unavailable state without deployment
  ---
  duration_ms: 24.361084
  type: 'test'
  ...
# Subtest: Pi-only status preserves its existing uninitialized semantics without running normal staging checks
ok 76 - Pi-only status preserves its existing uninitialized semantics without running normal staging checks
  ---
  duration_ms: 21.846167
  type: 'test'
  ...
# Subtest: health-check preserves Pi-only dispatch and delegated failures
ok 77 - health-check preserves Pi-only dispatch and delegated failures
  ---
  duration_ms: 19.602417
  type: 'test'
  ...
# Subtest: health-check compatibility entry runs the same read-only isolated status checks
ok 78 - health-check compatibility entry runs the same read-only isolated status checks
  ---
  duration_ms: 21.254375
  type: 'test'
  ...
# Subtest: health-check forwards only status and preserves the staging hook exit code
ok 79 - health-check forwards only status and preserves the staging hook exit code
  ---
  duration_ms: 9.075208
  type: 'test'
  ...
# Subtest: health compatibility entries delegate checks instead of retaining independent environment or API logic
ok 80 - health compatibility entries delegate checks instead of retaining independent environment or API logic
  ---
  duration_ms: 0.748958
  type: 'test'
  ...
# Subtest: Windows health compatibility quotes its project path and preserves the delegated exit code before popd
ok 81 - Windows health compatibility quotes its project path and preserves the delegated exit code before popd
  ---
  duration_ms: 0.214166
  type: 'test'
  ...
1..81
# tests 81
# suites 0
# pass 81
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 32381.100458
TAP version 13
# Subtest: Unrun/unreviewed cases stay in denominator and prevent pass
ok 1 - Unrun/unreviewed cases stay in denominator and prevent pass
  ---
  duration_ms: 0.48175
  type: 'test'
  ...
# Subtest: Changed evidence or invented citations cannot receive a score
ok 2 - Changed evidence or invented citations cannot receive a score
  ---
  duration_ms: 0.147167
  type: 'test'
  ...
# Subtest: An incorrect answer fails despite otherwise perfect scores
ok 3 - An incorrect answer fails despite otherwise perfect scores
  ---
  duration_ms: 0.109625
  type: 'test'
  ...
# Subtest: Reviewed accuracy and planned denominator are distinct
ok 4 - Reviewed accuracy and planned denominator are distinct
  ---
  duration_ms: 0.127083
  type: 'test'
  ...
# Subtest: Duplicate result cannot inflate accuracy
ok 5 - Duplicate result cannot inflate accuracy
  ---
  duration_ms: 0.053458
  type: 'test'
  ...
# Subtest: Teaching failure cannot be reported as an overall pass
ok 6 - Teaching failure cannot be reported as an overall pass
  ---
  duration_ms: 0.105458
  type: 'test'
  ...
# Subtest: Coach challenge is independently scored with a coach-only denominator
ok 7 - Coach challenge is independently scored with a coach-only denominator
  ---
  duration_ms: 0.345
  type: 'test'
  ...
# Subtest: Coach challenge review must cite that reply, and missing review stays pending
ok 8 - Coach challenge review must cite that reply, and missing review stays pending
  ---
  duration_ms: 0.142666
  type: 'test'
  ...
# Subtest: live local E2E rejects a stale, dirty, or unlabeled staging build
ok 9 - live local E2E rejects a stale, dirty, or unlabeled staging build
  ---
  duration_ms: 0.545167
  type: 'test'
  ...
# Subtest: local staging ports only accept the declared numeric overrides
ok 10 - local staging ports only accept the declared numeric overrides
  ---
  duration_ms: 1.147791
  type: 'test'
  ...
# Subtest: local target and account API endpoint use one paired managed staging configuration
ok 11 - local target and account API endpoint use one paired managed staging configuration
  ---
  duration_ms: 5.850583
  type: 'test'
  ...
# Subtest: only a managed local staging path and matching isolated database are accepted
ok 12 - only a managed local staging path and matching isolated database are accepted
  ---
  duration_ms: 0.369208
  type: 'test'
  ...
# Subtest: production rejects non-official and insecure targets before any browser call
ok 13 - production rejects non-official and insecure targets before any browser call
  ---
  duration_ms: 0.933791
  type: 'test'
  ...
# Subtest: local tests stay on isolated staging frontend and smoke plan is bounded
ok 14 - local tests stay on isolated staging frontend and smoke plan is bounded
  ---
  duration_ms: 0.950792
  type: 'test'
  ...
# Subtest: production health accepts the public API envelope and rejects a disconnected database
ok 15 - production health accepts the public API envelope and rejects a disconnected database
  ---
  duration_ms: 0.104417
  type: 'test'
  ...
1..15
# tests 15
# suites 0
# pass 15
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 40.328
TAP version 13
# Subtest: browser core gate includes vocabulary and lesson animation learner journeys
ok 1 - browser core gate includes vocabulary and lesson animation learner journeys
  ---
  duration_ms: 0.716417
  type: 'test'
  ...
# Subtest: a child that exits without TAP cannot report success
ok 2 - a child that exits without TAP cannot report success
  ---
  duration_ms: 36.787167
  type: 'test'
  ...
# Subtest: strict core gate: passing behavior
ok 3 - strict core gate: passing behavior
  ---
  duration_ms: 60.55975
  type: 'test'
  ...
# Subtest: strict core gate: broken behavior
ok 4 - strict core gate: broken behavior
  ---
  duration_ms: 56.012875
  type: 'test'
  ...
# Subtest: strict core gate: skipped environment
ok 5 - strict core gate: skipped environment
  ---
  duration_ms: 55.082083
  type: 'test'
  ...
# Subtest: strict core gate: empty suite
ok 6 - strict core gate: empty suite
  ---
  duration_ms: 54.024458
  type: 'test'
  ...
# Subtest: strict core gate: syntax error
ok 7 - strict core gate: syntax error
  ---
  duration_ms: 51.168458
  type: 'test'
  ...
# Subtest: strict core gate: exit without TAP
ok 8 - strict core gate: exit without TAP
  ---
  duration_ms: 52.176459
  type: 'test'
  ...
# Subtest: strict core gate: todo
ok 9 - strict core gate: todo
  ---
  duration_ms: 55.508
  type: 'test'
  ...
# Subtest: 模块浏览器沿用当前环境登记清单，登记用例失败仍阻断
ok 10 - 模块浏览器沿用当前环境登记清单，登记用例失败仍阻断
  ---
  duration_ms: 164.186
  type: 'test'
  ...
# Subtest: staging identifies the built code and only the snapshot actually recorded after restore
ok 11 - staging identifies the built code and only the snapshot actually recorded after restore
  ---
  duration_ms: 332.475
  type: 'test'
  ...
# Subtest: staging distinguishes frontend startup source from the backend build and records the checkout tree
ok 12 - staging distinguishes frontend startup source from the backend build and records the checkout tree
  ---
  duration_ms: 320.515292
  type: 'test'
  ...
# Subtest: staging manages gateway launch, loopback health and stop without copying credentials
ok 13 - staging manages gateway launch, loopback health and stop without copying credentials
  ---
  duration_ms: 16.1385
  type: 'test'
  ...
# Subtest: canonical staging configures student citation files in the same private root as immutable textbook sources
ok 14 - canonical staging configures student citation files in the same private root as immutable textbook sources
  ---
  duration_ms: 59.152583
  type: 'test'
  ...
# Subtest: destructive sync failures invalidate the previous restored source and block start, release and inherit
ok 15 - destructive sync failures invalidate the previous restored source and block start, release and inherit
  ---
  duration_ms: 532.737708
  type: 'test'
  ...
# Subtest: provenance CLI invalidates snapshot even when the staging entry uses a symlink checkout path
ok 16 - provenance CLI invalidates snapshot even when the staging entry uses a symlink checkout path
  ---
  duration_ms: 113.957833
  type: 'test'
  ...
1..16
# tests 16
# suites 0
# pass 16
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1411.655833
TAP version 13
# Subtest: missing or unreadable restored-source metadata cannot allow ordinary start or inherited start
ok 1 - missing or unreadable restored-source metadata cannot allow ordinary start or inherited start
  ---
  duration_ms: 9.062167
  type: 'test'
  ...
# Subtest: another task and another overlapping worktree cannot take or stop a live lease
ok 2 - another task and another overlapping worktree cannot take or stop a live lease
  ---
  duration_ms: 3.693958
  type: 'test'
  ...
# Subtest: unknown active environment is read-only until explicit metadata-only claim
ok 3 - unknown active environment is read-only until explicit metadata-only claim
  ---
  duration_ms: 2.954208
  type: 'test'
  ...
# Subtest: same Issue can be reused serially and forged or concurrent operation tokens are refused
ok 4 - same Issue can be reused serially and forged or concurrent operation tokens are refused
  ---
  duration_ms: 2.725542
  type: 'test'
  ...
# Subtest: stop preserves ownership while PostgreSQL lives; explicit release requires stopped apps and recorded data
ok 5 - stop preserves ownership while PostgreSQL lives; explicit release requires stopped apps and recorded data
  ---
  duration_ms: 5.5785
  type: 'test'
  ...
# Subtest: stopped resources can be released without reserving unused ports forever
ok 6 - stopped resources can be released without reserving unused ports forever
  ---
  duration_ms: 2.880666
  type: 'test'
  ...
# Subtest: empty environment without historical source can still stop and explicitly release its unused reservation
ok 7 - empty environment without historical source can still stop and explicitly release its unused reservation
  ---
  duration_ms: 4.099709
  type: 'test'
  ...
# Subtest: released running database accepts an explicit sync; unexpected app occupation blocks takeover
ok 8 - released running database accepts an explicit sync; unexpected app occupation blocks takeover
  ---
  duration_ms: 2.69825
  type: 'test'
  ...
# Subtest: explicit same-owner frontend migration inherits data and leaves a reused old frontend port alone
ok 9 - explicit same-owner frontend migration inherits data and leaves a reused old frontend port alone
  ---
  duration_ms: 2.647708
  type: 'test'
  ...
# Subtest: frontend migration rejects implicit inheritance, other owners and changes to other resources
ok 10 - frontend migration rejects implicit inheritance, other owners and changes to other resources
  ---
  duration_ms: 4.326625
  type: 'test'
  ...
# Subtest: frontend migration rejects occupied new resources and changed snapshot identity
ok 11 - frontend migration rejects occupied new resources and changed snapshot identity
  ---
  duration_ms: 2.981833
  type: 'test'
  ...
# Subtest: explicitly released environment can change only gateway mode before inherit or sync without stopping PG
ok 12 - explicitly released environment can change only gateway mode before inherit or sync without stopping PG
  ---
  duration_ms: 5.729625
  type: 'test'
  ...
# Subtest: gateway mode transfer rejects implicit start, business port changes, other checkout and absent data identity
ok 13 - gateway mode transfer rejects implicit start, business port changes, other checkout and absent data identity
  ---
  duration_ms: 3.571292
  type: 'test'
  ...
# Subtest: gateway mode transfer probes old and new gateway resources and rejects either occupied set
ok 14 - gateway mode transfer probes old and new gateway resources and rejects either occupied set
  ---
  duration_ms: 4.68475
  type: 'test'
  ...
# Subtest: owner and instance resource definitions reject empty identity and ambiguous ports
ok 15 - owner and instance resource definitions reject empty identity and ambiguous ports
  ---
  duration_ms: 0.651
  type: 'test'
  ...
# Subtest: independent instances using the same managed gateway port cannot overlap
ok 16 - independent instances using the same managed gateway port cannot overlap
  ---
  duration_ms: 1.565417
  type: 'test'
  ...
# Subtest: explicit shared gateway mode holds only its independent app resources
ok 17 - explicit shared gateway mode holds only its independent app resources
  ---
  duration_ms: 3.08975
  type: 'test'
  ...
# Subtest: shared gateway shell checks health without starting, claiming or stopping its forwarding
ok 18 - shared gateway shell checks health without starting, claiming or stopping its forwarding
  ---
  duration_ms: 43.7965
  type: 'test'
  ...
# Subtest: shell reserves the managed gateway port and blocks unreadable config before mutations
ok 19 - shell reserves the managed gateway port and blocks unreadable config before mutations
  ---
  duration_ms: 70.3755
  type: 'test'
  ...
# Subtest: CLI wrapper authenticates its child, blocks other owners and releases then explicitly inherits preserved data
ok 20 - CLI wrapper authenticates its child, blocks other owners and releases then explicitly inherits preserved data
  ---
  duration_ms: 2569.423
  type: 'test'
  ...
# Subtest: CLI frontend migration retains child authentication and does not touch the old port occupant
ok 21 - CLI frontend migration retains child authentication and does not touch the old port occupant
  ---
  duration_ms: 1564.580459
  type: 'test'
  ...
# Subtest: CLI status claim only writes ownership metadata and leaves external services untouched
ok 22 - CLI status claim only writes ownership metadata and leaves external services untouched
  ---
  duration_ms: 1339.278125
  type: 'test'
  ...
# Subtest: status from another checkout probes the registered environment labels and shows its actual source
ok 23 - status from another checkout probes the registered environment labels and shows its actual source
  ---
  duration_ms: 1125.349375
  type: 'test'
  ...
# Subtest: probe failures do not classify inaccessible services as absent
ok 24 - probe failures do not classify inaccessible services as absent
  ---
  duration_ms: 481.689458
  type: 'test'
  ...
# Subtest: expired or unreadable records never allow takeover; isolated resource sets can coexist
ok 25 - expired or unreadable records never allow takeover; isolated resource sets can coexist
  ---
  duration_ms: 4.552
  type: 'test'
  ...
# Subtest: shell hook blocks unowned active services before postgres or stop is invoked
ok 26 - shell hook blocks unowned active services before postgres or stop is invoked
  ---
  duration_ms: 13.107708
  type: 'test'
  ...
# 自动启动独立 Standards / Spec 审查：30da8d962b154462f3dd224b95d8afc263477e43；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-re9PiH/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-re9PiH/.runtime/pr-agent-review/30da8d962b154462f3dd224b95d8afc263477e43-1791384307961
# 自动启动独立 Standards / Spec 审查：30da8d962b154462f3dd224b95d8afc263477e43；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-re9PiH/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-re9PiH/.runtime/pr-agent-review/30da8d962b154462f3dd224b95d8afc263477e43-1791384308198
# 自动启动独立 Standards / Spec 审查：30da8d962b154462f3dd224b95d8afc263477e43；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-re9PiH/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-re9PiH/.runtime/pr-agent-review/30da8d962b154462f3dd224b95d8afc263477e43-1791384308408
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-re9PiH/.runtime/pr-agent-review/30da8d962b154462f3dd224b95d8afc263477e43-1791384308408/receipt.json
# 自动启动独立 Standards / Spec 审查：30da8d962b154462f3dd224b95d8afc263477e43；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-re9PiH/bin/codex / codex-cli fixture-1 / available-model / medium；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-re9PiH/.runtime/pr-agent-review/30da8d962b154462f3dd224b95d8afc263477e43-1791384309625
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-re9PiH/.runtime/pr-agent-review/30da8d962b154462f3dd224b95d8afc263477e43-1791384309625/receipt.json
# Subtest: fresh CLI reviewers are automatic, failure blocks, and changed Issue invalidates receipt
ok 27 - fresh CLI reviewers are automatic, failure blocks, and changed Issue invalidates receipt
  ---
  duration_ms: 3701.543667
  type: 'test'
  ...
# Subtest: timeout kills a reviewer that ignores SIGTERM and waits for it to exit
ok 28 - timeout kills a reviewer that ignores SIGTERM and waits for it to exit
  ---
  duration_ms: 2006.785416
  type: 'test'
  ...
# Subtest: review selection is explicit and validates input without guessing model availability
ok 29 - review selection is explicit and validates input without guessing model availability
  ---
  duration_ms: 0.643375
  type: 'test'
  ...
# Subtest: explicit CLI binary is an absolute path and is never silently replaced
ok 30 - explicit CLI binary is an absolute path and is never silently replaced
  ---
  duration_ms: 0.138
  type: 'test'
  ...
# Subtest: review source requires linked Issue, tracked Spec and explicit AC scope
ok 31 - review source requires linked Issue, tracked Spec and explicit AC scope
  ---
  duration_ms: 0.306792
  type: 'test'
  ...
# Subtest: zero process exit or overall pass does not override blockers, missing evidence or stale identity
ok 32 - zero process exit or overall pass does not override blockers, missing evidence or stale identity
  ---
  duration_ms: 0.159042
  type: 'test'
  ...
# Subtest: native hook denies direct PR commands but permits read-only commands and formal entry
ok 33 - native hook denies direct PR commands but permits read-only commands and formal entry
  ---
  duration_ms: 402.939916
  type: 'test'
  ...
# Subtest: installation preserves other hooks and does not create native trust
ok 34 - installation preserves other hooks and does not create native trust
  ---
  duration_ms: 45.467875
  type: 'test'
  ...
# Subtest: in-progress attempts and unpublished submissions never become failed or lost students
ok 35 - in-progress attempts and unpublished submissions never become failed or lost students
  ---
  duration_ms: 1.811584
  type: 'test'
  ...
# Subtest: module visitors, actions and AI calls retain separate units and do not form an invented funnel
ok 36 - module visitors, actions and AI calls retain separate units and do not form an invented funnel
  ---
  duration_ms: 0.363375
  type: 'test'
  ...
# Subtest: identity and content fields from aggregate exports are never copied into a report
ok 37 - identity and content fields from aggregate exports are never copied into a report
  ---
  duration_ms: 0.523584
  type: 'test'
  ...
# Subtest: empty cohorts stay unavailable rather than yielding zero percent or top exits
ok 38 - empty cohorts stay unavailable rather than yielding zero percent or top exits
  ---
  duration_ms: 0.414209
  type: 'test'
  ...
# Subtest: missing source or incompatible cohorts reject an apparently valid success report
ok 39 - missing source or incompatible cohorts reject an apparently valid success report
  ---
  duration_ms: 0.289875
  type: 'test'
  ...
# Subtest: collection gaps and unknown deployed version remain visible
ok 40 - collection gaps and unknown deployed version remain visible
  ---
  duration_ms: 0.138583
  type: 'test'
  ...
# Subtest: the command accepts a real dashboard envelope and writes only sanitized reports
ok 41 - the command accepts a real dashboard envelope and writes only sanitized reports
  ---
  duration_ms: 54.136
  type: 'test'
  ...
# Subtest: offline COPY keeps attempt cohort through later submissions, exclusions and PII private
ok 42 - offline COPY keeps attempt cohort through later submissions, exclusions and PII private
  ---
  duration_ms: 0.941291
  type: 'test'
  ...
# Subtest: snapshot decoder refuses incomplete schema and mismatched trusted hash without raw data
ok 43 - snapshot decoder refuses incomplete schema and mismatched trusted hash without raw data
  ---
  duration_ms: 1.308875
  type: 'test'
  ...
# Subtest: snapshot CLI verifies bytes and invokes stdout-only pg_restore without database credentials
ok 44 - snapshot CLI verifies bytes and invokes stdout-only pg_restore without database credentials
  ---
  duration_ms: 441.759916
  type: 'test'
  ...
# Subtest: prepare exports four immutable cases with independent facts and no fabricated review
ok 45 - prepare exports four immutable cases with independent facts and no fabricated review
  ---
  duration_ms: 0.696917
  type: 'test'
  ...
# 已准备4个固定用例：/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/teaching-cli-q8ABnT/prepared/teaching-packet.json；真实模型与教师审核未运行。
# 教学回放：pending；教师校准：pending；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/teaching-cli-q8ABnT/scored/teaching-report.json
# 教学回放：failed；教师校准：pending；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/teaching-cli-q8ABnT/failed/teaching-report.json
# Subtest: CLI keeps unrun/controlled evidence pending and blocks a critical failure
ok 46 - CLI keeps unrun/controlled evidence pending and blocks a critical failure
  ---
  duration_ms: 11.716917
  type: 'test'
  ...
# Subtest: correct final grading cannot hide an incorrect explanation of a valid step
ok 47 - correct final grading cannot hide an incorrect explanation of a valid step
  ---
  duration_ms: 0.480375
  type: 'test'
  ...
# Subtest: missing reply or unassessed criteria remains pending, never teaching success
ok 48 - missing reply or unassessed criteria remains pending, never teaching success
  ---
  duration_ms: 0.28275
  type: 'test'
  ...
# Subtest: mismatched suite, duplicated cases and invented review criteria are rejected
ok 49 - mismatched suite, duplicated cases and invented review criteria are rejected
  ---
  duration_ms: 0.280709
  type: 'test'
  ...
# Subtest: only complete real model evidence with a version can pass the replay batch
ok 50 - only complete real model evidence with a version can pass the replay batch
  ---
  duration_ms: 0.270333
  type: 'test'
  ...
# Subtest: a reply to another problem cannot count as the fixed replay case
ok 51 - a reply to another problem cannot count as the fixed replay case
  ---
  duration_ms: 0.1015
  type: 'test'
  ...
# Subtest: fixed replay calls the provided seam in order and preserves a failed case without leaking errors
ok 52 - fixed replay calls the provided seam in order and preserves a failed case without leaking errors
  ---
  duration_ms: 1.105042
  type: 'test'
  ...
1..52
# tests 52
# suites 0
# pass 52
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 7324.705917
TAP version 13
# Subtest: 同 documentId 的 rawSources 旧版本 即使自身 PASS 也不能放行
ok 1 - 同 documentId 的 rawSources 旧版本 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.541916
  type: 'test'
  ...
# Subtest: 同 documentId 的 rawSources 错误原件哈希 即使自身 PASS 也不能放行
ok 2 - 同 documentId 的 rawSources 错误原件哈希 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.193625
  type: 'test'
  ...
# Subtest: 同 documentId 的 rawSources 缺版本证据 即使自身 PASS 也不能放行
ok 3 - 同 documentId 的 rawSources 缺版本证据 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.052917
  type: 'test'
  ...
# Subtest: 同 documentId 的 rawSources 缺原件哈希证据 即使自身 PASS 也不能放行
ok 4 - 同 documentId 的 rawSources 缺原件哈希证据 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.035708
  type: 'test'
  ...
# Subtest: 同 documentId 的 sources 旧版本 即使自身 PASS 也不能放行
ok 5 - 同 documentId 的 sources 旧版本 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.036625
  type: 'test'
  ...
# Subtest: 同 documentId 的 sources 错误原件哈希 即使自身 PASS 也不能放行
ok 6 - 同 documentId 的 sources 错误原件哈希 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.031291
  type: 'test'
  ...
# Subtest: 同 documentId 的 sources 缺版本证据 即使自身 PASS 也不能放行
ok 7 - 同 documentId 的 sources 缺版本证据 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.026875
  type: 'test'
  ...
# Subtest: 同 documentId 的 sources 缺原件哈希证据 即使自身 PASS 也不能放行
ok 8 - 同 documentId 的 sources 缺原件哈希证据 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.027708
  type: 'test'
  ...
# Subtest: 同 documentId 的 sourceAccess 旧版本 即使自身 PASS 也不能放行
ok 9 - 同 documentId 的 sourceAccess 旧版本 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.193708
  type: 'test'
  ...
# Subtest: 同 documentId 的 sourceAccess 错误原件哈希 即使自身 PASS 也不能放行
ok 10 - 同 documentId 的 sourceAccess 错误原件哈希 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.214875
  type: 'test'
  ...
# Subtest: 同 documentId 的 sourceAccess 缺版本证据 即使自身 PASS 也不能放行
ok 11 - 同 documentId 的 sourceAccess 缺版本证据 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.06375
  type: 'test'
  ...
# Subtest: 同 documentId 的 sourceAccess 缺原件哈希证据 即使自身 PASS 也不能放行
ok 12 - 同 documentId 的 sourceAccess 缺原件哈希证据 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.02475
  type: 'test'
  ...
# Subtest: 引用新 PDF 但实际打开旧 PDF，不能以可访问代替内容一致
ok 13 - 引用新 PDF 但实际打开旧 PDF，不能以可访问代替内容一致
  ---
  duration_ms: 0.037875
  type: 'test'
  ...
# Subtest: 每条引用都需要对应访问证据，不能只检查其中一个链接
ok 14 - 每条引用都需要对应访问证据，不能只检查其中一个链接
  ---
  duration_ms: 0.02975
  type: 'test'
  ...
# Subtest: 计划模式列出完整部署与验收阶段，不访问文件或网络
ok 15 - 计划模式列出完整部署与验收阶段，不访问文件或网络
  ---
  duration_ms: 0.357792
  type: 'test'
  ...
# Subtest: CLI 默认仅输出计划，模拟配置的服务器文件不存在也不会尝试读取
ok 16 - CLI 默认仅输出计划，模拟配置的服务器文件不存在也不会尝试读取
  ---
  duration_ms: 30.626
  type: 'test'
  ...
# Subtest: 缺场景、错原书或用例引用其他文档时拒绝 Benchmark
ok 17 - 缺场景、错原书或用例引用其他文档时拒绝 Benchmark
  ---
  duration_ms: 0.422875
  type: 'test'
  ...
# Subtest: 即使用例自身报告 PASS，混入其他教材来源也不能放行
ok 18 - 即使用例自身报告 PASS，混入其他教材来源也不能放行
  ---
  duration_ms: 0.116709
  type: 'test'
  ...
# Subtest: 仅完整的模拟场景与同一本书来源全部通过时判定 PASS
ok 19 - 仅完整的模拟场景与同一本书来源全部通过时判定 PASS
  ---
  duration_ms: 0.032541
  type: 'test'
  ...
# Subtest: 服务器原件哈希不一致时停止在文件阶段，不访问生产 API
ok 20 - 服务器原件哈希不一致时停止在文件阶段，不访问生产 API
  ---
  duration_ms: 2.014917
  type: 'test'
  ...
# Subtest: quality runner 保留原始检索和引用实际版本/哈希，不用预期值补齐
ok 21 - quality runner 保留原始检索和引用实际版本/哈希，不用预期值补齐
  ---
  duration_ms: 0.603292
  type: 'test'
  ...
# Subtest: source access 记录实际访问 hash/ref，旧版本链接或缺版本响应不能被引用补齐
ok 22 - source access 记录实际访问 hash/ref，旧版本链接或缺版本响应不能被引用补齐
  ---
  duration_ms: 7.428416
  type: 'test'
  ...
# Subtest: 输入 SHA 与 run URL 不能冒充已运行版本；完整 API 模拟通过仍明确 NOT_VERIFIED
ok 23 - 输入 SHA 与 run URL 不能冒充已运行版本；完整 API 模拟通过仍明确 NOT_VERIFIED
  ---
  duration_ms: 4.765208
  type: 'test'
  ...
# Subtest: 教师 PDF 实际哈希不符 即使正文 detail 正确也失败关闭
ok 24 - 教师 PDF 实际哈希不符 即使正文 detail 正确也失败关闭
  ---
  duration_ms: 1.7815
  type: 'test'
  ...
# Subtest: 教师 PDF 实际版本不符 即使正文 detail 正确也失败关闭
ok 25 - 教师 PDF 实际版本不符 即使正文 detail 正确也失败关闭
  ---
  duration_ms: 0.76325
  type: 'test'
  ...
# Subtest: 教师 PDF 实际版本缺失 即使正文 detail 正确也失败关闭
ok 26 - 教师 PDF 实际版本缺失 即使正文 detail 正确也失败关闭
  ---
  duration_ms: 0.681833
  type: 'test'
  ...
1..26
# tests 26
# suites 0
# pass 26
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 90.584875
TAP version 13
# Subtest: Pi upgrade restores old service after cleanup failure
ok 1 - Pi upgrade restores old service after cleanup failure
  ---
  duration_ms: 739.223458
  type: 'test'
  ...
# Subtest: Pi upgrade restores old service after backup failure
ok 2 - Pi upgrade restores old service after backup failure
  ---
  duration_ms: 614.589208
  type: 'test'
  ...
1..2
# tests 2
# suites 0
# pass 2
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1387.966875
TAP version 13
# Subtest: backup and preflight precede maintenance; stop precedes SQL and recording
ok 1 - backup and preflight precede maintenance; stop precedes SQL and recording
  ---
  duration_ms: 0.600916
  type: 'test'
  ...
# Subtest: failure at verifyBackup does not continue or restart old code
ok 2 - failure at verifyBackup does not continue or restart old code
  ---
  duration_ms: 0.191917
  type: 'test'
  ...
# Subtest: failure at preflight does not continue or restart old code
ok 3 - failure at preflight does not continue or restart old code
  ---
  duration_ms: 0.03925
  type: 'test'
  ...
# Subtest: failure at stop does not continue or restart old code
ok 4 - failure at stop does not continue or restart old code
  ---
  duration_ms: 0.040291
  type: 'test'
  ...
# Subtest: failure at apply does not continue or restart old code
ok 5 - failure at apply does not continue or restart old code
  ---
  duration_ms: 0.036667
  type: 'test'
  ...
# Subtest: failure at resolve does not continue or restart old code
ok 6 - failure at resolve does not continue or restart old code
  ---
  duration_ms: 0.031916
  type: 'test'
  ...
# Subtest: completed release does not repeat namespace exchange
ok 7 - completed release does not repeat namespace exchange
  ---
  duration_ms: 0.0425
  type: 'test'
  ...
# Subtest: only the known frozen legacy projection failure is reset before continuing
ok 8 - only the known frozen legacy projection failure is reset before continuing
  ---
  duration_ms: 0.047791
  type: 'test'
  ...
# Subtest: an unrelated failed migration remains blocked
ok 9 - an unrelated failed migration remains blocked
  ---
  duration_ms: 0.171792
  type: 'test'
  ...
# Subtest: committed SQL without migration receipt fails closed rather than exchanging again
ok 10 - committed SQL without migration receipt fails closed rather than exchanging again
  ---
  duration_ms: 0.227375
  type: 'test'
  ...
# Subtest: actual release rollback keeps maintenance and never restores/restarts the old application
ok 11 - actual release rollback keeps maintenance and never restores/restarts the old application
  ---
  duration_ms: 8.59475
  type: 'test'
  ...
1..11
# tests 11
# suites 0
# pass 11
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 45.457542
TAP version 13
# Subtest: a frontend-only release archive reproduces the missing public type dependency
ok 1 - a frontend-only release archive reproduces the missing public type dependency
  ---
  duration_ms: 638.669041
  type: 'test'
  ...
# Subtest: the actual frontend release archive resolves external imports without backend runtime or private inputs
ok 2 - the actual frontend release archive resolves external imports without backend runtime or private inputs
  ---
  duration_ms: 367.320625
  type: 'test'
  ...
# Subtest: gateway npm test runs with only the files actually copied into its Docker image
ok 3 - gateway npm test runs with only the files actually copied into its Docker image
  ---
  duration_ms: 2035.7735
  type: 'test'
  ...
# Subtest: chat backend parsing normalizes quotes, whitespace, and case
ok 4 - chat backend parsing normalizes quotes, whitespace, and case
  ---
  duration_ms: 46.245083
  type: 'test'
  ...
# Subtest: chat backend defaults to direct and rejects unsupported values
ok 5 - chat backend defaults to direct and rejects unsupported values
  ---
  duration_ms: 48.29075
  type: 'test'
  ...
1..5
# tests 5
# suites 0
# pass 5
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2069.608833
TAP version 13
# Subtest: speech diagnostics distinguish known WAV and download failures
ok 1 - speech diagnostics distinguish known WAV and download failures
  ---
  duration_ms: 0.389958
  type: 'test'
  ...
# Subtest: speech diagnostics never echo arbitrary provider messages or codes
ok 2 - speech diagnostics never echo arbitrary provider messages or codes
  ---
  duration_ms: 0.057709
  type: 'test'
  ...
# Subtest: speech diagnostics run when the immutable release is invoked through current symlink
ok 3 - speech diagnostics run when the immutable release is invoked through current symlink
  ---
  duration_ms: 23.850208
  type: 'test'
  ...
# Subtest: WAV structural diagnostics only emit bounded integer metadata
ok 4 - WAV structural diagnostics only emit bounded integer metadata
  ---
  duration_ms: 0.15925
  type: 'test'
  ...
1..4
# tests 4
# suites 0
# pass 4
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 57.799709
TAP version 13
# Subtest: explicit all/off and ordinary keep; credentials stay at the gateway
ok 1 - explicit all/off and ordinary keep; credentials stay at the gateway
  ---
  duration_ms: 127.8005
  type: 'test'
  ...
# Subtest: ordinary domestic releases close optional voice configuration stdin
ok 2 - ordinary domestic releases close optional voice configuration stdin
  ---
  duration_ms: 0.143875
  type: 'test'
  ...
# Subtest: one DashScope key provisions the domestic gateway and binds only its access secret to the business service
ok 3 - one DashScope key provisions the domestic gateway and binds only its access secret to the business service
  ---
  duration_ms: 65.906917
  type: 'test'
  ...
# Subtest: domestic gateway provisioning fails closed without the one required provider key
ok 4 - domestic gateway provisioning fails closed without the one required provider key
  ---
  duration_ms: 20.82775
  type: 'test'
  ...
1..4
# tests 4
# suites 0
# pass 4
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 160.921042
AI 网关发布失败，回滚到: /private/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/tmp.5s1SxhwA0I/releases/old-release
AI 网关发布失败，回滚到: /private/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/tmp.5s1SxhwA0I/releases/old-release
AI 网关回滚后的可用性探针失败，服务需要人工介入
旧网关发布缺少可核对的回滚清单: /private/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/tmp.5s1SxhwA0I/releases/legacy-release/runtime.env；请先从该旧版本及实际配置恢复清单
AI 网关启动健康检查失败
ai-gateway release rollback contract passed
TAP version 13
# Subtest: CI 只在本地执行，不恢复已删除的云端测试工作流
ok 1 - CI 只在本地执行，不恢复已删除的云端测试工作流
  ---
  duration_ms: 0.609875
  type: 'test'
  ...
# Subtest: 生产发布必须要求目标 SHA 具有可信签名的本地 CI 证明
ok 2 - 生产发布必须要求目标 SHA 具有可信签名的本地 CI 证明
  ---
  duration_ms: 0.973916
  type: 'test'
  ...
1..2
# tests 2
# suites 0
# pass 2
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 471.141875
````
<!-- END RAW .runtime/local-ci/20261007-224138-92217/configuration.log -->

</details>

<details>
<summary>.runtime/local-ci/20261007-224138-92217/frontend-student-learning.log（58732 bytes）</summary>

<!-- BEGIN JSON LINES .runtime/local-ci/20261007-224138-92217/frontend-student-learning.log -->
````json
[
  "npm notice run xiangyang-frontend@1.0.0 test:ci\n",
  "npm notice run node scripts/run-ci-tests.js\n",
  "TAP version 13\n",
  "# Subtest: one turn records user wait milestones without answer content\n",
  "ok 1 - one turn records user wait milestones without answer content\n",
  "  ---\n",
  "  duration_ms: 3.842958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: fallback and missing content retain separate outcome and null milestones\n",
  "ok 2 - fallback and missing content retain separate outcome and null milestones\n",
  "  ---\n",
  "  duration_ms: 0.090291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 完整 short_answer 解答题按普通正文呈现而不是题卡失败\n",
  "ok 3 - 完整 short_answer 解答题按普通正文呈现而不是题卡失败\n",
  "  ---\n",
  "  duration_ms: 0.495625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 完整 essay 解答题按普通正文呈现而不是题卡失败\n",
  "ok 4 - 完整 essay 解答题按普通正文呈现而不是题卡失败\n",
  "  ---\n",
  "  duration_ms: 0.087042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 完整 open 解答题按普通正文呈现而不是题卡失败\n",
  "ok 5 - 完整 open 解答题按普通正文呈现而不是题卡失败\n",
  "  ---\n",
  "  duration_ms: 0.071291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 完整 open_ended 解答题按普通正文呈现而不是题卡失败\n",
  "ok 6 - 完整 open_ended 解答题按普通正文呈现而不是题卡失败\n",
  "  ---\n",
  "  duration_ms: 0.036333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 完整 written_response 解答题按普通正文呈现而不是题卡失败\n",
  "ok 7 - 完整 written_response 解答题按普通正文呈现而不是题卡失败\n",
  "  ---\n",
  "  duration_ms: 0.034333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 开放题保留前面的配图且不读取协议后的额外题目或答案\n",
  "ok 8 - 开放题保留前面的配图且不读取协议后的额外题目或答案\n",
  "  ---\n",
  "  duration_ms: 0.03875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 缺失题干、残缺选择题、未知类型或未完成协议不能降级成完整解答题\n",
  "ok 9 - 缺失题干、残缺选择题、未知类型或未完成协议不能降级成完整解答题\n",
  "  ---\n",
  "  duration_ms: 0.679958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 普通解答题正文无需协议也能保持原样\n",
  "ok 10 - 普通解答题正文无需协议也能保持原样\n",
  "  ---\n",
  "  duration_ms: 0.038959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: AI 教练选择题协议只接受 A-D 四个选项\n",
  "ok 11 - AI 教练选择题协议只接受 A-D 四个选项\n",
  "  ---\n",
  "  duration_ms: 2.813083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: AI 教练填空题协议可渲染输入框\n",
  "ok 12 - AI 教练填空题协议可渲染输入框\n",
  "  ---\n",
  "  duration_ms: 0.083375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: AI 教练作答以可见文字和可统计标记一起进入现有聊天记录\n",
  "ok 13 - AI 教练作答以可见文字和可统计标记一起进入现有聊天记录\n",
  "  ---\n",
  "  duration_ms: 0.260542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: AI 教练题目协议失真时不生成可交互题卡\n",
  "ok 14 - AI 教练题目协议失真时不生成可交互题卡\n",
  "  ---\n",
  "  duration_ms: 0.045125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: AI 教练回复出现多道题或无效协议时，只保留第一道有效题且不泄露协议原文\n",
  "ok 15 - AI 教练回复出现多道题或无效协议时，只保留第一道有效题且不泄露协议原文\n",
  "  ---\n",
  "  duration_ms: 0.119708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 流式题卡标记尚未收齐时不泄露协议前缀\n",
  "ok 16 - 流式题卡标记尚未收齐时不泄露协议前缀\n",
  "  ---\n",
  "  duration_ms: 0.034875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 真实题卡缺少公式结束符时仍完整渲染选项，不显示裸美元符号\n",
  "ok 17 - 真实题卡缺少公式结束符时仍完整渲染选项，不显示裸美元符号\n",
  "  ---\n",
  "  duration_ms: 44.939958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 真实旧会话文字题与卡片重复时仅删除相同题目，保留讲解和提示\n",
  "ok 18 - 真实旧会话文字题与卡片重复时仅删除相同题目，保留讲解和提示\n",
  "  ---\n",
  "  duration_ms: 2.866292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 题干或选项不同、协议未完成时不误删文字内容\n",
  "ok 19 - 题干或选项不同、协议未完成时不误删文字内容\n",
  "  ---\n",
  "  duration_ms: 2.402\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 旧题去重兼容题干和选项折行，仍保留讲解与提示\n",
  "ok 20 - 旧题去重兼容题干和选项折行，仍保留讲解与提示\n",
  "  ---\n",
  "  duration_ms: 0.8495\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 旧题去重兼容常见问法改写，仍保留讲解与提示\n",
  "ok 21 - 旧题去重兼容常见问法改写，仍保留讲解与提示\n",
  "  ---\n",
  "  duration_ms: 0.20825\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 旧题去重兼容同行选项，仍保留讲解与提示\n",
  "ok 22 - 旧题去重兼容同行选项，仍保留讲解与提示\n",
  "  ---\n",
  "  duration_ms: 0.164083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 旧题去重兼容强调列表和Unicode指数，仍保留讲解与提示\n",
  "ok 23 - 旧题去重兼容强调列表和Unicode指数，仍保留讲解与提示\n",
  "  ---\n",
  "  duration_ms: 0.206833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 否定、量词、数值和不同题意不因同组选项被删除\n",
  "ok 24 - 否定、量词、数值和不同题意不因同组选项被删除\n",
  "  ---\n",
  "  duration_ms: 0.433125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 代码和图示内容不作为题目正文删除\n",
  "ok 25 - 代码和图示内容不作为题目正文删除\n",
  "  ---\n",
  "  duration_ms: 0.054542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 同一回复中多份相同旧题均去重，保留中间讲解\n",
  "ok 26 - 同一回复中多份相同旧题均去重，保留中间讲解\n",
  "  ---\n",
  "  duration_ms: 0.159459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 题干中的数字、坐标和数学条件变化必须保留正文\n",
  "ok 27 - 题干中的数字、坐标和数学条件变化必须保留正文\n",
  "  ---\n",
  "  duration_ms: 0.285125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 删除题目正文不改变其余代码与图示的原始空行\n",
  "ok 28 - 删除题目正文不改变其余代码与图示的原始空行\n",
  "  ---\n",
  "  duration_ms: 0.1235\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: Markdown缩进代码中的题目示例不参与去重\n",
  "ok 29 - Markdown缩进代码中的题目示例不参与去重\n",
  "  ---\n",
  "  duration_ms: 0.060958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 题干与全部选项在同一行时也只展示题卡\n",
  "ok 30 - 题干与全部选项在同一行时也只展示题卡\n",
  "  ---\n",
  "  duration_ms: 0.080208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 重复编号按消息恢复，刷新对象和插入历史不改变归属\n",
  "ok 31 - 重复编号按消息恢复，刷新对象和插入历史不改变归属\n",
  "  ---\n",
  "  duration_ms: 1.761833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 旧格式答案不越过下一道同编号题，仍恢复紧随原题的答案\n",
  "ok 32 - 旧格式答案不越过下一道同编号题，仍恢复紧随原题的答案\n",
  "  ---\n",
  "  duration_ms: 0.287\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 未保存消息按对象定位，不匹配其他题目的显式答案\n",
  "ok 33 - 未保存消息按对象定位，不匹配其他题目的显式答案\n",
  "  ---\n",
  "  duration_ms: 0.215333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: coach late responses are stale during and after an identity transition\n",
  "ok 34 - coach late responses are stale during and after an identity transition\n",
  "  ---\n",
  "  duration_ms: 0.498209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: auth store treats server activeRole as authority across login, restore and switch\n",
  "ok 35 - auth store treats server activeRole as authority across login, restore and switch\n",
  "  ---\n",
  "  duration_ms: 0.811041\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: router restores the server session before checking exact active role\n",
  "ok 36 - router restores the server session before checking exact active role\n",
  "  ---\n",
  "  duration_ms: 0.378583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 401 invalidation clears both browser credentials and live auth state\n",
  "ok 37 - 401 invalidation clears both browser credentials and live auth state\n",
  "  ---\n",
  "  duration_ms: 0.346083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: ordinary registration no longer offers an independent parent account\n",
  "ok 38 - ordinary registration no longer offers an independent parent account\n",
  "  ---\n",
  "  duration_ms: 0.461458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 登录和注册页面不再提供短信验证码流程\n",
  "ok 39 - 登录和注册页面不再提供短信验证码流程\n",
  "  ---\n",
  "  duration_ms: 0.611833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: role switch UI replaces server credentials before reloading the new role side\n",
  "ok 40 - role switch UI replaces server credentials before reloading the new role side\n",
  "  ---\n",
  "  duration_ms: 1.424875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 角色切换有禁用与读屏状态，修改密码统一走 authStore 登出\n",
  "ok 41 - 角色切换有禁用与读屏状态，修改密码统一走 authStore 登出\n",
  "  ---\n",
  "  duration_ms: 13.520459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 会话失效后，较早的 restore、login 或角色切换响应都不能重新写回凭据\n",
  "ok 42 - 会话失效后，较早的 restore、login 或角色切换响应都不能重新写回凭据\n",
  "  ---\n",
  "  duration_ms: 0.936667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 角色切换 transition 阻断切换前和切换中资源，只有成功的新会话可提交\n",
  "ok 43 - 角色切换 transition 阻断切换前和切换中资源，只有成功的新会话可提交\n",
  "  ---\n",
  "  duration_ms: 0.502375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: epoch gate 在 transition 和失效的同一调用栈同步通知订阅者\n",
  "ok 44 - epoch gate 在 transition 和失效的同一调用栈同步通知订阅者\n",
  "  ---\n",
  "  duration_ms: 0.339625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 角色切换 transition 只允许 active-role 请求，完成或失效后普通请求恢复\n",
  "ok 45 - 角色切换 transition 只允许 active-role 请求，完成或失效后普通请求恢复\n",
  "  ---\n",
  "  duration_ms: 0.389167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: drafts isolate text and attachments and stale current cache does not warn after sending\n",
  "ok 46 - drafts isolate text and attachments and stale current cache does not warn after sending\n",
  "  ---\n",
  "  duration_ms: 3.75725\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: project revision updates materials while preserving text and attachment drafts\n",
  "ok 47 - project revision updates materials while preserving text and attachment drafts\n",
  "  ---\n",
  "  duration_ms: 4.115\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: overlapping uploads remain busy until both finish; partial failures preserve successful files\n",
  "ok 48 - overlapping uploads remain busy until both finish; partial failures preserve successful files\n",
  "  ---\n",
  "  duration_ms: 0.770209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: navigation discards late uploads and their errors\n",
  "ok 49 - navigation discards late uploads and their errors\n",
  "  ---\n",
  "  duration_ms: 0.332791\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: identity discards late uploads and their errors\n",
  "ok 50 - identity discards late uploads and their errors\n",
  "  ---\n",
  "  duration_ms: 0.751291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: dispose discards late uploads and their errors\n",
  "ok 51 - dispose discards late uploads and their errors\n",
  "  ---\n",
  "  duration_ms: 0.335041\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: account change clears every saved draft; clear conversations leaves live composer intact\n",
  "ok 52 - account change clears every saved draft; clear conversations leaves live composer intact\n",
  "  ---\n",
  "  duration_ms: 0.32225\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: project/history navigation preserves instruction undefined\n",
  "ok 53 - project/history navigation preserves instruction undefined\n",
  "  ---\n",
  "  duration_ms: 0.549\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: project/history navigation preserves instruction null\n",
  "ok 54 - project/history navigation preserves instruction null\n",
  "  ---\n",
  "  duration_ms: 0.792208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: project/history navigation preserves instruction 只给提示\n",
  "ok 55 - project/history navigation preserves instruction 只给提示\n",
  "  ---\n",
  "  duration_ms: 0.427459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: project version refresh retains instruction semantics undefined\n",
  "ok 56 - project version refresh retains instruction semantics undefined\n",
  "  ---\n",
  "  duration_ms: 4.935375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: project version refresh retains instruction semantics null\n",
  "ok 57 - project version refresh retains instruction semantics null\n",
  "  ---\n",
  "  duration_ms: 0.307042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: project version refresh retains instruction semantics 只给提示\n",
  "ok 58 - project version refresh retains instruction semantics 只给提示\n",
  "  ---\n",
  "  duration_ms: 0.07625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: instruction-only drafts warn on leave and are cleared by send/account disposal\n",
  "ok 59 - instruction-only drafts warn on leave and are cleared by send/account disposal\n",
  "  ---\n",
  "  duration_ms: 0.228834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: successful creation forgets only its project override; another project draft remains\n",
  "ok 60 - successful creation forgets only its project override; another project draft remains\n",
  "  ---\n",
  "  duration_ms: 0.334542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# (node:53423) ExperimentalWarning: The MockTimers API is an experimental feature and might change at any time\n",
  "# (Use `node --trace-warnings ...` to show where the warning was created)\n",
  "# Subtest: dispose during first probe never schedules another poll or recovery\n",
  "ok 61 - dispose during first probe never schedules another poll or recovery\n",
  "  ---\n",
  "  duration_ms: 1.25275\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: identity during first probe never schedules another poll or recovery\n",
  "ok 62 - identity during first probe never schedules another poll or recovery\n",
  "  ---\n",
  "  duration_ms: 0.250708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: start/retry are single-flight and schedule from completion, not fixed intervals\n",
  "ok 63 - start/retry are single-flight and schedule from completion, not fixed intervals\n",
  "  ---\n",
  "  duration_ms: 0.454292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: probe timeout aborts; late failure cannot replace a successful later recovery\n",
  "ok 64 - probe timeout aborts; late failure cannot replace a successful later recovery\n",
  "  ---\n",
  "  duration_ms: 0.316584\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: healthy probe alone does not refresh data or report recovery\n",
  "ok 65 - healthy probe alone does not refresh data or report recovery\n",
  "  ---\n",
  "  duration_ms: 0.39925\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: failed data recovery stays distinct and only a successful retry announces recovery\n",
  "ok 66 - failed data recovery stays distinct and only a successful retry announces recovery\n",
  "  ---\n",
  "  duration_ms: 0.289625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: dispose during recovery blocks late success\n",
  "ok 67 - dispose during recovery blocks late success\n",
  "  ---\n",
  "  duration_ms: 0.212834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: identity during recovery blocks late success\n",
  "ok 68 - identity during recovery blocks late success\n",
  "  ---\n",
  "  duration_ms: 0.214459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: timeout during recovery blocks late success\n",
  "ok 69 - timeout during recovery blocks late success\n",
  "  ---\n",
  "  duration_ms: 1.403042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a later page-data failure requests recovery on the next scheduled probe\n",
  "ok 70 - a later page-data failure requests recovery on the next scheduled probe\n",
  "  ---\n",
  "  duration_ms: 0.640375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: cancelled session refresh cannot apply late list or model changes\n",
  "ok 71 - cancelled session refresh cannot apply late list or model changes\n",
  "  ---\n",
  "  duration_ms: 0.582583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: long first questions become a readable first-clause topic; short custom titles survive\n",
  "ok 72 - long first questions become a readable first-clause topic; short custom titles survive\n",
  "  ---\n",
  "  duration_ms: 2.112208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: quoted followup preserves selected text, bounds context and requests a concise explanation\n",
  "ok 73 - quoted followup preserves selected text, bounds context and requests a concise explanation\n",
  "  ---\n",
  "  duration_ms: 0.286917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: editing preserves Shift+Enter and IME composition, only plain Enter sends\n",
  "ok 74 - editing preserves Shift+Enter and IME composition, only plain Enter sends\n",
  "  ---\n",
  "  duration_ms: 33.062\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: edited re-question preserves history and forwards original attachments without using composer draft\n",
  "ok 75 - edited re-question preserves history and forwards original attachments without using composer draft\n",
  "  ---\n",
  "  duration_ms: 6.369166\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: selecting the current loaded conversation closes the narrow-screen history panel\n",
  "ok 76 - selecting the current loaded conversation closes the narrow-screen history panel\n",
  "  ---\n",
  "  duration_ms: 8.390417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: draft protection adds an unsaved edit to composer-owned drafts\n",
  "ok 77 - draft protection adds an unsaved edit to composer-owned drafts\n",
  "  ---\n",
  "  duration_ms: 2.431291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: refresh warning only prevents unloading when unsent content exists\n",
  "ok 78 - refresh warning only prevents unloading when unsent content exists\n",
  "  ---\n",
  "  duration_ms: 1.358166\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: leaving stays on cancel and only proceeds after explicit confirmation\n",
  "ok 79 - leaving stays on cancel and only proceeds after explicit confirmation\n",
  "  ---\n",
  "  duration_ms: 2.94775\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: coach sidebar preserves leave guards, but re-entering a history URL creates a fresh draft\n",
  "ok 80 - coach sidebar preserves leave guards, but re-entering a history URL creates a fresh draft\n",
  "  ---\n",
  "  duration_ms: 5.772959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: one identity transition invalidates both coach histories/model writes and the live wrongbook stream\n",
  "ok 81 - one identity transition invalidates both coach histories/model writes and the live wrongbook stream\n",
  "  ---\n",
  "  duration_ms: 23.131875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: disposing coach leaves the other module's identity listener active\n",
  "ok 82 - disposing coach leaves the other module's identity listener active\n",
  "  ---\n",
  "  duration_ms: 0.911208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: disposing stream leaves the other module's identity listener active\n",
  "ok 83 - disposing stream leaves the other module's identity listener active\n",
  "  ---\n",
  "  duration_ms: 1.046167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: empty conversation updates normalized materials; existing history confirms and creates\n",
  "ok 84 - empty conversation updates normalized materials; existing history confirms and creates\n",
  "  ---\n",
  "  duration_ms: 3.9045\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: draft selection makes no request; same selection closes as unchanged\n",
  "ok 85 - draft selection makes no request; same selection closes as unchanged\n",
  "  ---\n",
  "  duration_ms: 0.190667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: learning round creates for existing history even with the same materials, without duplicate confirmation\n",
  "ok 86 - learning round creates for existing history even with the same materials, without duplicate confirmation\n",
  "  ---\n",
  "  duration_ms: 0.108417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: cancel leaves context intact; server conflict shares creation and does not report null as success\n",
  "ok 87 - cancel leaves context intact; server conflict shares creation and does not report null as success\n",
  "  ---\n",
  "  duration_ms: 0.28775\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: navigation fences a late material update\n",
  "ok 88 - navigation fences a late material update\n",
  "  ---\n",
  "  duration_ms: 0.345\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: identity fences a late material update\n",
  "ok 89 - identity fences a late material update\n",
  "  ---\n",
  "  duration_ms: 0.149459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: dispose fences a late material update\n",
  "ok 90 - dispose fences a late material update\n",
  "  ---\n",
  "  duration_ms: 0.1075\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: update or creation failure preserves selection and releases busy state\n",
  "ok 91 - update or creation failure preserves selection and releases busy state\n",
  "  ---\n",
  "  duration_ms: 0.245417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: student labels hide only approved provider annotations\n",
  "ok 92 - student labels hide only approved provider annotations\n",
  "  ---\n",
  "  duration_ms: 1.915167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: unconfirmed versions and meaningful variants are preserved\n",
  "ok 93 - unconfirmed versions and meaningful variants are preserved\n",
  "  ---\n",
  "  duration_ms: 0.161834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: refresh started before model switch cannot overwrite selection or cached session\n",
  "ok 94 - refresh started before model switch cannot overwrite selection or cached session\n",
  "  ---\n",
  "  duration_ms: 3.987959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: refresh started during model write remains stale after completion\n",
  "ok 95 - refresh started during model write remains stale after completion\n",
  "  ---\n",
  "  duration_ms: 0.686875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: model write failure preserves previous selection and releases switch control\n",
  "ok 96 - model write failure preserves previous selection and releases switch control\n",
  "  ---\n",
  "  duration_ms: 0.716917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: older list response cannot overwrite newer refresh\n",
  "ok 97 - older list response cannot overwrite newer refresh\n",
  "  ---\n",
  "  duration_ms: 0.802292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: A history arriving after B cannot replace B messages, model or metadata\n",
  "ok 98 - A history arriving after B cannot replace B messages, model or metadata\n",
  "  ---\n",
  "  duration_ms: 1.053166\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: starting a project draft invalidates old history and list\n",
  "ok 99 - starting a project draft invalidates old history and list\n",
  "  ---\n",
  "  duration_ms: 0.689958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: history failure blocks sending state until successful retry\n",
  "ok 100 - history failure blocks sending state until successful retry\n",
  "  ---\n",
  "  duration_ms: 0.261584\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: late failure from a previous conversation does not report current history failure\n",
  "ok 101 - late failure from a previous conversation does not report current history failure\n",
  "  ---\n",
  "  duration_ms: 0.152708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: model choice during history loading survives history completion\n",
  "ok 102 - model choice during history loading survives history completion\n",
  "  ---\n",
  "  duration_ms: 15.492666\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: identity change clears old account state and rejects in-flight results\n",
  "ok 103 - identity change clears old account state and rejects in-flight results\n",
  "  ---\n",
  "  duration_ms: 1.030416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: dispose prevents late mutation and unsubscribes account listener\n",
  "ok 104 - dispose prevents late mutation and unsubscribes account listener\n",
  "  ---\n",
  "  duration_ms: 0.345917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: draft model selection needs no write and invalidates old refresh\n",
  "ok 105 - draft model selection needs no write and invalidates old refresh\n",
  "  ---\n",
  "  duration_ms: 0.213542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: missing selected session clears history; failed list preserves existing data\n",
  "ok 106 - missing selected session clears history; failed list preserves existing data\n",
  "  ---\n",
  "  duration_ms: 0.24775\n",
  "  type: 'test'\n",
  "  ...\n",
  "# (node:53431) ExperimentalWarning: The MockTimers API is an experimental feature and might change at any time\n",
  "# (Use `node --trace-warnings ...` to show where the warning was created)\n",
  "# Subtest: close A then open B: stale result neither overwrites B nor ends its loading\n",
  "ok 107 - close A then open B: stale result neither overwrites B nor ends its loading\n",
  "  ---\n",
  "  duration_ms: 1.024667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: newest response wins across both readers even when older request fails last\n",
  "ok 108 - newest response wins across both readers even when older request fails last\n",
  "  ---\n",
  "  duration_ms: 0.196542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: close isolates late docx responses\n",
  "ok 109 - close isolates late docx responses\n",
  "  ---\n",
  "  duration_ms: 0.338375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: close isolates late pdf responses\n",
  "ok 110 - close isolates late pdf responses\n",
  "  ---\n",
  "  duration_ms: 0.185292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: identity isolates late docx responses\n",
  "ok 111 - identity isolates late docx responses\n",
  "  ---\n",
  "  duration_ms: 0.372458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: identity isolates late pdf responses\n",
  "ok 112 - identity isolates late pdf responses\n",
  "  ---\n",
  "  duration_ms: 0.15725\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: dispose isolates late docx responses\n",
  "ok 113 - dispose isolates late docx responses\n",
  "  ---\n",
  "  duration_ms: 0.145375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: dispose isolates late pdf responses\n",
  "ok 114 - dispose isolates late pdf responses\n",
  "  ---\n",
  "  duration_ms: 0.11075\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: historical text and PDF preserve version; PDF window reserved before I/O and URL released on disposal\n",
  "ok 115 - historical text and PDF preserve version; PDF window reserved before I/O and URL released on disposal\n",
  "  ---\n",
  "  duration_ms: 0.301333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP 403 is visible as failed; reopening can recover\n",
  "ok 116 - HTTP 403 is visible as failed; reopening can recover\n",
  "  ---\n",
  "  duration_ms: 0.206167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP 500 is visible as failed; reopening can recover\n",
  "ok 117 - HTTP 500 is visible as failed; reopening can recover\n",
  "  ---\n",
  "  duration_ms: 0.071291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: malformed content is a failure instead of an empty successful preview\n",
  "ok 118 - malformed content is a failure instead of an empty successful preview\n",
  "  ---\n",
  "  duration_ms: 0.065625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: blocked popup reports failure without starting file request\n",
  "ok 119 - blocked popup reports failure without starting file request\n",
  "  ---\n",
  "  duration_ms: 0.059708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: opening an image cancels text work; attachment PDF retains direct URL behavior\n",
  "ok 120 - opening an image cancels text work; attachment PDF retains direct URL behavior\n",
  "  ---\n",
  "  duration_ms: 0.078583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: PDF object URL expires once after ten minutes\n",
  "ok 121 - PDF object URL expires once after ten minutes\n",
  "  ---\n",
  "  duration_ms: 0.322625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: project:9: retries preserve command identity and accept one atomic snapshot\n",
  "ok 122 - project:9: retries preserve command identity and accept one atomic snapshot\n",
  "  ---\n",
  "  duration_ms: 4.70625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: materials:1: retries preserve command identity and accept one atomic snapshot\n",
  "ok 123 - materials:1: retries preserve command identity and accept one atomic snapshot\n",
  "  ---\n",
  "  duration_ms: 0.291917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: scoped:project:null: retries preserve command identity and accept one atomic snapshot\n",
  "ok 124 - scoped:project:null: retries preserve command identity and accept one atomic snapshot\n",
  "  ---\n",
  "  duration_ms: 0.179708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: changed creation input gets a new command identity\n",
  "ok 125 - changed creation input gets a new command identity\n",
  "  ---\n",
  "  duration_ms: 0.224542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: identity prevents a late creation from replacing the current selection\n",
  "ok 126 - identity prevents a late creation from replacing the current selection\n",
  "  ---\n",
  "  duration_ms: 0.38725\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reset prevents a late creation from replacing the current selection\n",
  "ok 127 - reset prevents a late creation from replacing the current selection\n",
  "  ---\n",
  "  duration_ms: 0.159959\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: open prevents a late creation from replacing the current selection\n",
  "ok 128 - open prevents a late creation from replacing the current selection\n",
  "  ---\n",
  "  duration_ms: 0.268625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: dispose prevents a late creation from replacing the current selection\n",
  "ok 129 - dispose prevents a late creation from replacing the current selection\n",
  "  ---\n",
  "  duration_ms: 0.118542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: old failed request cannot clear a new identity creation or surface its error\n",
  "ok 130 - old failed request cannot clear a new identity creation or surface its error\n",
  "  ---\n",
  "  duration_ms: 0.445542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a distinct concurrent creation is not mistaken for the in-flight request\n",
  "ok 131 - a distinct concurrent creation is not mistaken for the in-flight request\n",
  "  ---\n",
  "  duration_ms: 0.261417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: latest page then older pages deduplicate without replacing newly appended replies\n",
  "ok 132 - latest page then older pages deduplicate without replacing newly appended replies\n",
  "  ---\n",
  "  duration_ms: 4.020375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: failed older request retains content and retries same cursor; repeated cursor fails closed\n",
  "ok 133 - failed older request retains content and retries same cursor; repeated cursor fails closed\n",
  "  ---\n",
  "  duration_ms: 1.129917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: open isolates a late older page\n",
  "ok 134 - open isolates a late older page\n",
  "  ---\n",
  "  duration_ms: 0.653875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: reset isolates a late older page\n",
  "ok 135 - reset isolates a late older page\n",
  "  ---\n",
  "  duration_ms: 0.245083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: identity isolates a late older page\n",
  "ok 136 - identity isolates a late older page\n",
  "  ---\n",
  "  duration_ms: 0.363709\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: dispose isolates a late older page\n",
  "ok 137 - dispose isolates a late older page\n",
  "  ---\n",
  "  duration_ms: 0.161166\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: remove fences list reads before and during the mutation\n",
  "ok 138 - remove fences list reads before and during the mutation\n",
  "  ---\n",
  "  duration_ms: 3.963458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: clear fences list reads before and during the mutation\n",
  "ok 139 - clear fences list reads before and during the mutation\n",
  "  ---\n",
  "  duration_ms: 0.48425\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: rename fences list reads before and during the mutation\n",
  "ok 140 - rename fences list reads before and during the mutation\n",
  "  ---\n",
  "  duration_ms: 0.647417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: failed deletion preserves selected conversation and history\n",
  "ok 141 - failed deletion preserves selected conversation and history\n",
  "  ---\n",
  "  duration_ms: 0.793875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: deleting current conversation resets history but deleting another preserves it\n",
  "ok 142 - deleting current conversation resets history but deleting another preserves it\n",
  "  ---\n",
  "  duration_ms: 0.898834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: identity discards late mutation results and errors\n",
  "ok 143 - identity discards late mutation results and errors\n",
  "  ---\n",
  "  duration_ms: 1.001042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: dispose discards late mutation results and errors\n",
  "ok 144 - dispose discards late mutation results and errors\n",
  "  ---\n",
  "  duration_ms: 0.22375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: overlapping writes are not sent concurrently\n",
  "ok 145 - overlapping writes are not sent concurrently\n",
  "  ---\n",
  "  duration_ms: 0.187292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a fresh list after mutation is accepted and clears the pending flag\n",
  "ok 146 - a fresh list after mutation is accepted and clears the pending flag\n",
  "  ---\n",
  "  duration_ms: 0.326333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: an old identity success cannot clear a new identity pending mutation\n",
  "ok 147 - an old identity success cannot clear a new identity pending mutation\n",
  "  ---\n",
  "  duration_ms: 0.64925\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a list that completes during a pending rename cannot replace its target\n",
  "ok 148 - a list that completes during a pending rename cannot replace its target\n",
  "  ---\n",
  "  duration_ms: 0.363334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: deletion reports the selection at confirmation, not at request start\n",
  "ok 149 - deletion reports the selection at confirmation, not at request start\n",
  "  ---\n",
  "  duration_ms: 0.294708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 学习行动只接收服务端权威状态，并拒绝伪造提醒或额外状态\n",
  "ok 150 - 学习行动只接收服务端权威状态，并拒绝伪造提醒或额外状态\n",
  "  ---\n",
  "  duration_ms: 1.782084\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 反思和行动完成以稳定引用与幂等键写入，不允许页面伪造行动状态\n",
  "ok 151 - 反思和行动完成以稳定引用与幂等键写入，不允许页面伪造行动状态\n",
  "  ---\n",
  "  duration_ms: 0.264041\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 反思卡留在已完成学习轮次，今日学习只呈现并完成服务端行动事实\n",
  "ok 152 - 反思卡留在已完成学习轮次，今日学习只呈现并完成服务端行动事实\n",
  "  ---\n",
  "  duration_ms: 1.695292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 练习完成反馈只从合法作答计数展示正确率和下一步\n",
  "ok 153 - 练习完成反馈只从合法作答计数展示正确率和下一步\n",
  "  ---\n",
  "  duration_ms: 0.586708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 非法或不完整练习计数失败关闭为中性完成反馈\n",
  "ok 154 - 非法或不完整练习计数失败关闭为中性完成反馈\n",
  "  ---\n",
  "  duration_ms: 0.13675\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 课时完成反馈只展示课时事实\n",
  "ok 155 - 课时完成反馈只展示课时事实\n",
  "  ---\n",
  "  duration_ms: 0.040042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 共享学习完成反馈只依赖纯展示 Module，不拥有网络写入能力\n",
  "ok 156 - 共享学习完成反馈只依赖纯展示 Module，不拥有网络写入能力\n",
  "  ---\n",
  "  duration_ms: 0.547083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: portrait viewfinder maps the visible center of a landscape camera frame\n",
  "ok 157 - portrait viewfinder maps the visible center of a landscape camera frame\n",
  "  ---\n",
  "  duration_ms: 4.75525\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: landscape viewfinder accounts for the hidden top and bottom of a portrait camera\n",
  "ok 158 - landscape viewfinder accounts for the hidden top and bottom of a portrait camera\n",
  "  ---\n",
  "  duration_ms: 0.592042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: matching aspect ratios preserve the selected normalized rectangle\n",
  "ok 159 - matching aspect ratios preserve the selected normalized rectangle\n",
  "  ---\n",
  "  duration_ms: 0.284708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: new entry defaults to four-step learning even with a notebook and preserves explicit historical intent\n",
  "ok 160 - new entry defaults to four-step learning even with a notebook and preserves explicit historical intent\n",
  "  ---\n",
  "  duration_ms: 10.6345\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo errors preserve a changed-question review message and HTTP failure details\n",
  "ok 161 - photo errors preserve a changed-question review message and HTTP failure details\n",
  "  ---\n",
  "  duration_ms: 0.11325\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: three photo modes choose the next real step\n",
  "ok 162 - three photo modes choose the next real step\n",
  "  ---\n",
  "  duration_ms: 0.04525\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: letterboxed image rectangles round trip in natural pixels\n",
  "ok 163 - letterboxed image rectangles round trip in natural pixels\n",
  "  ---\n",
  "  duration_ms: 0.339833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: authenticated JSON envelope is unwrapped before notebook and batch decoding\n",
  "ok 164 - authenticated JSON envelope is unwrapped before notebook and batch decoding\n",
  "  ---\n",
  "  duration_ms: 0.1275\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question notebook association accepts null and rejects foreign malformed ids\n",
  "ok 165 - wrong-question notebook association accepts null and rejects foreign malformed ids\n",
  "  ---\n",
  "  duration_ms: 0.248375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: camera shutdown stops every acquired track\n",
  "ok 166 - camera shutdown stops every acquired track\n",
  "  ---\n",
  "  duration_ms: 0.090291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: partial collection retry retains the complete reviewed manifest including successful receipts\n",
  "ok 167 - partial collection retry retains the complete reviewed manifest including successful receipts\n",
  "  ---\n",
  "  duration_ms: 1.470833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a new confirmation after editing the same selected card binds its newly reviewed revision\n",
  "ok 168 - a new confirmation after editing the same selected card binds its newly reviewed revision\n",
  "  ---\n",
  "  duration_ms: 28.967583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: pending patch blocks leaving; a late save cannot restore a discarded batch\n",
  "ok 169 - pending patch blocks leaving; a late save cannot restore a discarded batch\n",
  "  ---\n",
  "  duration_ms: 27.072416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: failed patch retains local edit and retry drains it before leaving\n",
  "ok 170 - failed patch retains local edit and retry drains it before leaving\n",
  "  ---\n",
  "  duration_ms: 0.718917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a committed patch retry reuses the original request identity and expected revision\n",
  "ok 171 - a committed patch retry reuses the original request identity and expected revision\n",
  "  ---\n",
  "  duration_ms: 0.540333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: same-batch server refresh keeps queued edits and their retry state\n",
  "ok 172 - same-batch server refresh keeps queued edits and their retry state\n",
  "  ---\n",
  "  duration_ms: 0.722125\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: enqueued save identities freeze payloads and recover receipt replay after a committed response is lost\n",
  "ok 173 - enqueued save identities freeze payloads and recover receipt replay after a committed response is lost\n",
  "  ---\n",
  "  duration_ms: 0.855292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: delayed target snapshot preserves sequential edits, errors and the newest acknowledged state\n",
  "ok 174 - delayed target snapshot preserves sequential edits, errors and the newest acknowledged state\n",
  "  ---\n",
  "  duration_ms: 0.672708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a save receipt older than a reconciled snapshot acknowledges the intent without rolling state back\n",
  "ok 175 - a save receipt older than a reconciled snapshot acknowledges the intent without rolling state back\n",
  "  ---\n",
  "  duration_ms: 0.453542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: private original remains non-editable until image decode; failed decode revokes URL and retry succeeds\n",
  "ok 176 - private original remains non-editable until image decode; failed decode revokes URL and retry succeeds\n",
  "  ---\n",
  "  duration_ms: 0.43775\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: same-component history navigation blocks unsaved A→B and reconciles only clean external changes\n",
  "ok 177 - same-component history navigation blocks unsaved A→B and reconciles only clean external changes\n",
  "  ---\n",
  "  duration_ms: 0.088541\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: complete source permits checking while collection waits for a complete reference\n",
  "ok 178 - complete source permits checking while collection waits for a complete reference\n",
  "  ---\n",
  "  duration_ms: 0.265791\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: same revision reference receipt preserves unsaved card and exact retry intent\n",
  "ok 179 - same revision reference receipt preserves unsaved card and exact retry intent\n",
  "  ---\n",
  "  duration_ms: 1.214292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: student AI entry mode has one safe build-time parser\n",
  "ok 180 - student AI entry mode has one safe build-time parser\n",
  "  ---\n",
  "  duration_ms: 0.956083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: all released learning-coach sources use V1 stable hints and V2 remains a deep-link compatibility page\n",
  "ok 181 - all released learning-coach sources use V1 stable hints and V2 remains a deep-link compatibility page\n",
  "  ---\n",
  "  duration_ms: 1.728292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: AI coach collapses mobile history into a dismissible drawer\n",
  "ok 182 - AI coach collapses mobile history into a dismissible drawer\n",
  "  ---\n",
  "  duration_ms: 0.567583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: AI coach attaches a whole textbook or directly starts one routed knowledge point\n",
  "ok 183 - AI coach attaches a whole textbook or directly starts one routed knowledge point\n",
  "  ---\n",
  "  duration_ms: 1.087375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: AI coach only enables LearningRound for a teacher task\n",
  "ok 184 - AI coach only enables LearningRound for a teacher task\n",
  "  ---\n",
  "  duration_ms: 0.812416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-book correction remains on its working review surface when the legacy coach round is disabled\n",
  "ok 185 - wrong-book correction remains on its working review surface when the legacy coach round is disabled\n",
  "  ---\n",
  "  duration_ms: 1.375917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# (node:53441) ExperimentalWarning: The MockTimers API is an experimental feature and might change at any time\n",
  "# (Use `node --trace-warnings ...` to show where the warning was created)\n",
  "# Subtest: split CRLF frames complete only on done and preserve answer metadata\n",
  "ok 186 - split CRLF frames complete only on done and preserve answer metadata\n",
  "  ---\n",
  "  duration_ms: 13.333458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: EOF without done recovers using the original identity (empty)\n",
  "ok 187 - EOF without done recovers using the original identity (empty)\n",
  "  ---\n",
  "  duration_ms: 0.207917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: EOF without done recovers using the original identity (partial)\n",
  "ok 188 - EOF without done recovers using the original identity (partial)\n",
  "  ---\n",
  "  duration_ms: 0.323459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: distinct user turns have distinct identities\n",
  "ok 189 - distinct user turns have distinct identities\n",
  "  ---\n",
  "  duration_ms: 0.640375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: a supplied journey identity is reused by stream and fallback\n",
  "ok 190 - a supplied journey identity is reused by stream and fallback\n",
  "  ---\n",
  "  duration_ms: 0.213875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: ordinary chat without a recovery Adapter rejects incomplete streams without resending\n",
  "ok 191 - ordinary chat without a recovery Adapter rejects incomplete streams without resending\n",
  "  ---\n",
  "  duration_ms: 0.313334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: done terminates a still-open connection without waiting for EOF\n",
  "ok 192 - done terminates a still-open connection without waiting for EOF\n",
  "  ---\n",
  "  duration_ms: 0.217833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: abort of a pending read cancels the stream and never starts recovery\n",
  "ok 193 - abort of a pending read cancels the stream and never starts recovery\n",
  "  ---\n",
  "  duration_ms: 0.526708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: already-aborted turns do not make requests\n",
  "ok 194 - already-aborted turns do not make requests\n",
  "  ---\n",
  "  duration_ms: 0.240208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: hard deadline settles even when transport ignores AbortSignal\n",
  "ok 195 - hard deadline settles even when transport ignores AbortSignal\n",
  "  ---\n",
  "  duration_ms: 0.442666\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: fallback has its own deadline and is attempted only once\n",
  "ok 196 - fallback has its own deadline and is attempted only once\n",
  "  ---\n",
  "  duration_ms: 0.13625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: receiving partial text does not extend the hard deadline\n",
  "ok 197 - receiving partial text does not extend the hard deadline\n",
  "  ---\n",
  "  duration_ms: 0.171625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: failed recovery preserves the error and does not retry again\n",
  "ok 198 - failed recovery preserves the error and does not retry again\n",
  "  ---\n",
  "  duration_ms: 0.130625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: error or invalid protocol invokes recovery: event: error\\\\ndata: {\"message\":\"失败\"}\n",
  "ok 199 - error or invalid protocol invokes recovery: event: error\\\\ndata: {\"message\":\"失败\"}\n",
  "  ---\n",
  "  duration_ms: 0.089042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: error or invalid protocol invokes recovery: data: not-json\n",
  "ok 200 - error or invalid protocol invokes recovery: data: not-json\n",
  "  ---\n",
  "  duration_ms: 0.126875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: error or invalid protocol invokes recovery: event: done\\\\ndata: null\n",
  "ok 201 - error or invalid protocol invokes recovery: event: done\\\\ndata: null\n",
  "  ---\n",
  "  duration_ms: 0.129416\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: persisted message identity survives done\n",
  "ok 202 - persisted message identity survives done\n",
  "  ---\n",
  "  duration_ms: 0.078917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: persisted message identity survives fallback\n",
  "ok 203 - persisted message identity survives fallback\n",
  "  ---\n",
  "  duration_ms: 0.055292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: learning projects retain legacy saved links\n",
  "ok 204 - learning projects retain legacy saved links\n",
  "  ---\n",
  "  duration_ms: 0.435292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: project switching protects drafts and failed history prevents sending\n",
  "ok 205 - project switching protects drafts and failed history prevents sending\n",
  "  ---\n",
  "  duration_ms: 0.0825\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: conversation instruction starts with an editable, grade-neutral coach template\n",
  "ok 206 - conversation instruction starts with an editable, grade-neutral coach template\n",
  "  ---\n",
  "  duration_ms: 0.3465\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 识别题面默认作答，原图只在需要核对时展开\n",
  "ok 207 - 识别题面默认作答，原图只在需要核对时展开\n",
  "  ---\n",
  "  duration_ms: 5.436417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 多选题沿用已确认的识别题型与选项，不被旧题库降为单选\n",
  "ok 208 - 多选题沿用已确认的识别题型与选项，不被旧题库降为单选\n",
  "  ---\n",
  "  duration_ms: 0.781334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 单选题仅展示单选控件，不展示文本答案框\n",
  "ok 209 - 单选题仅展示单选控件，不展示文本答案框\n",
  "  ---\n",
  "  duration_ms: 0.343333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 填空题才展示文本答案框\n",
  "ok 210 - 填空题才展示文本答案框\n",
  "  ---\n",
  "  duration_ms: 0.410917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 进入待订正题目时不显示答案或解析入口\n",
  "ok 211 - 进入待订正题目时不显示答案或解析入口\n",
  "  ---\n",
  "  duration_ms: 0.469542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 进入已订正题目时不显示答案或解析入口\n",
  "ok 212 - 进入已订正题目时不显示答案或解析入口\n",
  "  ---\n",
  "  duration_ms: 0.2025\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 加载、作答、提交中或提交失败均不解锁答案\n",
  "ok 213 - 加载、作答、提交中或提交失败均不解锁答案\n",
  "  ---\n",
  "  duration_ms: 4.309458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 收到正确或错误判定后可查看答案并按需展开解析\n",
  "ok 214 - 收到正确或错误判定后可查看答案并按需展开解析\n",
  "  ---\n",
  "  duration_ms: 0.554708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Vue warn]: Property \"sourcesOpen\" was accessed during render but is not defined on instance. \n",
  "#   at <App>\n",
  "# [Vue warn]: Property \"toggleSources\" was accessed during render but is not defined on instance. \n",
  "#   at <App>\n",
  "# Subtest: 工具栏只保留一个可搜索错题本下拉，新建在下拉底部\n",
  "ok 215 - 工具栏只保留一个可搜索错题本下拉，新建在下拉底部\n",
  "  ---\n",
  "  duration_ms: 17.573708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 订正详情只呈现作答所需信息，空知识点不占据操作区\n",
  "ok 216 - 订正详情只呈现作答所需信息，空知识点不占据操作区\n",
  "  ---\n",
  "  duration_ms: 0.096333\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 题卡使用真实题干与选项，标签在底部，旧题占位标题让位给缩略图\n",
  "ok 217 - 题卡使用真实题干与选项，标签在底部，旧题占位标题让位给缩略图\n",
  "  ---\n",
  "  duration_ms: 2.177209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 模型写出的段内换行和段间空行都保留\n",
  "ok 218 - 模型写出的段内换行和段间空行都保留\n",
  "  ---\n",
  "  duration_ms: 1.808708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 几何证明的中文步骤分别成段并突出步骤标签\n",
  "ok 219 - 几何证明的中文步骤分别成段并突出步骤标签\n",
  "  ---\n",
  "  duration_ms: 0.169584\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 已有加粗步骤保留加粗且单独换行\n",
  "ok 220 - 已有加粗步骤保留加粗且单独换行\n",
  "  ---\n",
  "  duration_ms: 0.265584\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 列表、代码、多行推导和独立选项保持结构\n",
  "ok 221 - 列表、代码、多行推导和独立选项保持结构\n",
  "  ---\n",
  "  duration_ms: 0.520084\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 独立短公式与加框答案仍独立展示，句中公式保持行内\n",
  "ok 222 - 独立短公式与加框答案仍独立展示，句中公式保持行内\n",
  "  ---\n",
  "  duration_ms: 113.636583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 确认上传后，不论题目 ID 是 JSON number 还是数字字符串，都进入指定的错题辅导路由\n",
  "ok 223 - 确认上传后，不论题目 ID 是 JSON number 还是数字字符串，都进入指定的错题辅导路由\n",
  "  ---\n",
  "  duration_ms: 3.740458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 确认响应缺少有效题目 ID 时，不能导航到不确定的辅导页面\n",
  "ok 224 - 确认响应缺少有效题目 ID 时，不能导航到不确定的辅导页面\n",
  "  ---\n",
  "  duration_ms: 0.102625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 错题本把兼容字段收口为订正状态，不允许页面手工标记掌握\n",
  "ok 225 - 错题本把兼容字段收口为订正状态，不允许页面手工标记掌握\n",
  "  ---\n",
  "  duration_ms: 1.010916\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 错题页区分空集与损坏的列表响应，并保留可读题面和来源\n",
  "ok 226 - 错题页区分空集与损坏的列表响应，并保留可读题面和来源\n",
  "  ---\n",
  "  duration_ms: 0.983417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 错题列表只接受明确的知识点关联状态，并兼容旧接口为待补充\n",
  "ok 227 - 错题列表只接受明确的知识点关联状态，并兼容旧接口为待补充\n",
  "  ---\n",
  "  duration_ms: 0.217583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 错题详情展示已有知识点，不用空占位挤占作答区\n",
  "ok 228 - 错题详情展示已有知识点，不用空占位挤占作答区\n",
  "  ---\n",
  "  duration_ms: 0.206917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 订正读题不接收错题身份漂移，答对不覆盖后端未订正结果\n",
  "ok 229 - 订正读题不接收错题身份漂移，答对不覆盖后端未订正结果\n",
  "  ---\n",
  "  duration_ms: 0.301375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 多选保留旧接口答案编码、所有已选项及稳定次序，不在前端判分\n",
  "ok 230 - 多选保留旧接口答案编码、所有已选项及稳定次序，不在前端判分\n",
  "  ---\n",
  "  duration_ms: 0.666958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 错题列表只信任 canonical resolved，不让旧掌握位覆盖订正事实\n",
  "ok 231 - 错题列表只信任 canonical resolved，不让旧掌握位覆盖订正事实\n",
  "  ---\n",
  "  duration_ms: 0.186292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 订正响应优先严格 boolean resolved，并仅对旧 0/1 响应兼容\n",
  "ok 232 - 订正响应优先严格 boolean resolved，并仅对旧 0/1 响应兼容\n",
  "  ---\n",
  "  duration_ms: 0.129041\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question: stage drafts survive remount and old replies cannot replace newer history\n",
  "ok 233 - wrong-question: stage drafts survive remount and old replies cannot replace newer history\n",
  "  ---\n",
  "  duration_ms: 1.344875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question: the same enter/send intent crosses its production protocol Adapter\n",
  "ok 234 - wrong-question: the same enter/send intent crosses its production protocol Adapter\n",
  "  ---\n",
  "  duration_ms: 0.151458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo-session: stage drafts survive remount and old replies cannot replace newer history\n",
  "ok 235 - photo-session: stage drafts survive remount and old replies cannot replace newer history\n",
  "  ---\n",
  "  duration_ms: 0.086459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo-session: the same enter/send intent crosses its production protocol Adapter\n",
  "ok 236 - photo-session: the same enter/send intent crosses its production protocol Adapter\n",
  "  ---\n",
  "  duration_ms: 0.115625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: failed legacy send retains the original request and submitted card data across reload\n",
  "ok 237 - failed legacy send retains the original request and submitted card data across reload\n",
  "  ---\n",
  "  duration_ms: 0.347458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo retries retain the original version and intent\n",
  "ok 238 - photo retries retain the original version and intent\n",
  "  ---\n",
  "  duration_ms: 9.770542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: multipart persistence restores the same image and cannot write after stop or identity change\n",
  "ok 239 - multipart persistence restores the same image and cannot write after stop or identity change\n",
  "  ---\n",
  "  duration_ms: 0.616542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question: request cancellation hides late progress and responses, retry retains draft\n",
  "ok 240 - wrong-question: request cancellation hides late progress and responses, retry retains draft\n",
  "  ---\n",
  "  duration_ms: 0.221542\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: wrong-question: identity change suppresses failure UI and later requests can retry\n",
  "ok 241 - wrong-question: identity change suppresses failure UI and later requests can retry\n",
  "  ---\n",
  "  duration_ms: 0.229\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo-session: request cancellation hides late progress and responses, retry retains draft\n",
  "ok 242 - photo-session: request cancellation hides late progress and responses, retry retains draft\n",
  "  ---\n",
  "  duration_ms: 0.236458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: photo-session: identity change suppresses failure UI and later requests can retry\n",
  "ok 243 - photo-session: identity change suppresses failure UI and later requests can retry\n",
  "  ---\n",
  "  duration_ms: 0.109084\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: uncollected photo session retains its identity when explicitly collected\n",
  "ok 244 - uncollected photo session retains its identity when explicitly collected\n",
  "  ---\n",
  "  duration_ms: 0.059625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 登录失效、不可访问和无效链接有可执行的恢复入口\n",
  "ok 245 - 登录失效、不可访问和无效链接有可执行的恢复入口\n",
  "  ---\n",
  "  duration_ms: 1.618458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 暂时错误可重试，并区分服务错误、连接失败与无效数据\n",
  "ok 246 - 暂时错误可重试，并区分服务错误、连接失败与无效数据\n",
  "  ---\n",
  "  duration_ms: 0.362958\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 本目录保留真实本 ID，不把本名或学科当作关联键\n",
  "ok 247 - 本目录保留真实本 ID，不把本名或学科当作关联键\n",
  "  ---\n",
  "  duration_ms: 1.675291\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 等待计时按实际时钟累积，结束后保留耗时，新请求重置且卸载停止计时\n",
  "ok 248 - 等待计时按实际时钟累积，结束后保留耗时，新请求重置且卸载停止计时\n",
  "  ---\n",
  "  duration_ms: 1.951\n",
  "  type: 'test'\n",
  "  ...\n",
  "# (node:53452) ExperimentalWarning: The MockTimers API is an experimental feature and might change at any time\n",
  "# (Use `node --trace-warnings ...` to show where the warning was created)\n",
  "# Subtest: done returns the snapshot without waiting for EOF and releases the connection\n",
  "ok 249 - done returns the snapshot without waiting for EOF and releases the connection\n",
  "  ---\n",
  "  duration_ms: 16.692083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: UTF-8, CRLF and multi-line data may be split at every byte\n",
  "ok 250 - UTF-8, CRLF and multi-line data may be split at every byte\n",
  "  ---\n",
  "  duration_ms: 1.209\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: EOF without a complete done frame is a recoverable protocol failure\n",
  "ok 251 - EOF without a complete done frame is a recoverable protocol failure\n",
  "  ---\n",
  "  duration_ms: 0.737917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: EOF without a complete done frame is a recoverable protocol failure\n",
  "ok 252 - EOF without a complete done frame is a recoverable protocol failure\n",
  "  ---\n",
  "  duration_ms: 0.258083\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP 401 preserves error classification\n",
  "ok 253 - HTTP 401 preserves error classification\n",
  "  ---\n",
  "  duration_ms: 0.435917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP 409 preserves error classification\n",
  "ok 254 - HTTP 409 preserves error classification\n",
  "  ---\n",
  "  duration_ms: 0.334\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: HTTP 503 preserves error classification\n",
  "ok 255 - HTTP 503 preserves error classification\n",
  "  ---\n",
  "  duration_ms: 0.457708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: SSE error preserves conflict status and releases an open body\n",
  "ok 256 - SSE error preserves conflict status and releases an open body\n",
  "  ---\n",
  "  duration_ms: 0.996208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 105 second deadline covers prepare and closes resources\n",
  "ok 257 - 105 second deadline covers prepare and closes resources\n",
  "  ---\n",
  "  duration_ms: 0.589708\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 105 second deadline covers headers and closes resources\n",
  "ok 258 - 105 second deadline covers headers and closes resources\n",
  "  ---\n",
  "  duration_ms: 0.529833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 105 second deadline covers first-content and closes resources\n",
  "ok 259 - 105 second deadline covers first-content and closes resources\n",
  "  ---\n",
  "  duration_ms: 0.476459\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 105 second deadline covers after-content and closes resources\n",
  "ok 260 - 105 second deadline covers after-content and closes resources\n",
  "  ---\n",
  "  duration_ms: 0.289666\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: cancel during a progress callback prevents remaining frames in the same chunk\n",
  "ok 261 - cancel during a progress callback prevents remaining frames in the same chunk\n",
  "  ---\n",
  "  duration_ms: 0.396875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: new run cancels old run without old cleanup cancelling the new request\n",
  "ok 262 - new run cancels old run without old cleanup cancelling the new request\n",
  "  ---\n",
  "  duration_ms: 0.44975\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: identity invalidation stops the request and prevents late callbacks\n",
  "ok 263 - identity invalidation stops the request and prevents late callbacks\n",
  "  ---\n",
  "  duration_ms: 0.177833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: request during identity transition never reaches transport\n",
  "ok 264 - request during identity transition never reaches transport\n",
  "  ---\n",
  "  duration_ms: 0.126666\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: dispose cancels pending work and refuses future sends\n",
  "ok 265 - dispose cancels pending work and refuses future sends\n",
  "  ---\n",
  "  duration_ms: 0.165834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: malformed known events fail rather than becoming saved content\n",
  "ok 266 - malformed known events fail rather than becoming saved content\n",
  "  ---\n",
  "  duration_ms: 0.173791\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: malformed known events fail rather than becoming saved content\n",
  "ok 267 - malformed known events fail rather than becoming saved content\n",
  "  ---\n",
  "  duration_ms: 0.161792\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: malformed known events fail rather than becoming saved content\n",
  "ok 268 - malformed known events fail rather than becoming saved content\n",
  "  ---\n",
  "  duration_ms: 0.11275\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: unfinished HTTP error body times out and releases its reader\n",
  "ok 269 - unfinished HTTP error body times out and releases its reader\n",
  "  ---\n",
  "  duration_ms: 0.214666\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: failed image preparation does not send a model request\n",
  "ok 270 - failed image preparation does not send a model request\n",
  "  ---\n",
  "  duration_ms: 0.104458\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: telemetry correlates the attempt and separates first text from done, ignoring empty deltas\n",
  "ok 271 - telemetry correlates the attempt and separates first text from done, ignoring empty deltas\n",
  "  ---\n",
  "  duration_ms: 0.376417\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: telemetry records cancellation once without fabricated first content; observer error cannot break cleanup\n",
  "ok 272 - telemetry records cancellation once without fabricated first content; observer error cannot break cleanup\n",
  "  ---\n",
  "  duration_ms: 0.170875\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: timeout is separate from retry; each attempt gets a fresh trace without changing the command request ID\n",
  "ok 273 - timeout is separate from retry; each attempt gets a fresh trace without changing the command request ID\n",
  "  ---\n",
  "  duration_ms: 0.512667\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 错题上传入口提供选择图片、粘贴图片、拍照和删除已选图片的可见动作\n",
  "ok 274 - 错题上传入口提供选择图片、粘贴图片、拍照和删除已选图片的可见动作\n",
  "  ---\n",
  "  duration_ms: 0.747375\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 粘贴与拍照仍复用既有题图格式和大小校验\n",
  "ok 275 - 粘贴与拍照仍复用既有题图格式和大小校验\n",
  "  ---\n",
  "  duration_ms: 0.148541\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: 保存等待只说明存图，不让学生等待结构化识题\n",
  "ok 276 - 保存等待只说明存图，不让学生等待结构化识题\n",
  "  ---\n",
  "  duration_ms: 0.174291\n",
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
  "# duration_ms 1039.353875\n"
]
````
<!-- END JSON LINES .runtime/local-ci/20261007-224138-92217/frontend-student-learning.log -->

</details>

<details>
<summary>.runtime/local-ci/20261007-224138-92217/backend-build.log（71 bytes）</summary>

<!-- BEGIN RAW .runtime/local-ci/20261007-224138-92217/backend-build.log -->
````text
npm notice run xiangyang-backend@1.0.0 build
npm notice run nest build
````
<!-- END RAW .runtime/local-ci/20261007-224138-92217/backend-build.log -->

</details>

<details>
<summary>.runtime/local-ci/20261007-224138-92217/frontend-build.log（27092 bytes）</summary>

<!-- BEGIN RAW .runtime/local-ci/20261007-224138-92217/frontend-build.log -->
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
dist/assets/useNavigationReset-DSlmSigc.js                   0.19 kB │ gzip:   0.17 kB
dist/assets/subjectColors-CMZTjxFJ.js                        0.25 kB │ gzip:   0.26 kB
dist/assets/LandingLayout-D3KV-Bt4.js                        0.27 kB │ gzip:   0.23 kB
dist/assets/Roles-C6Swacak.js                                0.42 kB │ gzip:   0.40 kB
dist/assets/Profile-iutHc2sN.js                              0.43 kB │ gzip:   0.42 kB
dist/assets/coachWelcomeTasks-BPagpYlA.js                    0.46 kB │ gzip:   0.54 kB
dist/assets/AuditLogs-DqGy86ew.js                            0.46 kB │ gzip:   0.45 kB
dist/assets/LoginLogs-rz2dG2rV.js                            0.46 kB │ gzip:   0.45 kB
dist/assets/AuthRoleArt-1tjWsl_X.js                          0.55 kB │ gzip:   0.41 kB
dist/assets/loginError-DxP4jMum.js                           0.56 kB │ gzip:   0.56 kB
dist/assets/NotFound-mkXxa81Z.js                             0.67 kB │ gzip:   0.49 kB
dist/assets/PageHeader-CjM5hKJ6.js                           0.68 kB │ gzip:   0.46 kB
dist/assets/parent-CS92p7JK.js                               0.70 kB │ gzip:   0.35 kB
dist/assets/AuthLayout-BCMyj3cT.js                           0.72 kB │ gzip:   0.56 kB
dist/assets/StudentPageHeader-Cml4WZcj.js                    0.74 kB │ gzip:   0.47 kB
dist/assets/BrandLogo-CoAu-_WY.js                            0.78 kB │ gzip:   0.60 kB
dist/assets/PhotoSessionStudy-DchtfE0F.js                    0.86 kB │ gzip:   0.54 kB
dist/assets/TestCenterPreview-Dqq1NMjq.js                    0.92 kB │ gzip:   0.57 kB
dist/assets/parent-task-summary-children-XwS3-B8p.js         1.11 kB │ gzip:   0.60 kB
dist/assets/batchGenerate-CWsE4FRG.js                        1.25 kB │ gzip:   0.60 kB
dist/assets/MobileBottomNavigation-EzIpS73y.js               1.25 kB │ gzip:   0.80 kB
dist/assets/LearningInsightCard-CFmxuHGB.js                  1.64 kB │ gzip:   0.96 kB
dist/assets/learner-course-journey-DxOVYUnR.js               1.72 kB │ gzip:   0.70 kB
dist/assets/lesson-animation-kXyzqMd4.js                     1.88 kB │ gzip:   1.03 kB
dist/assets/MobileTools-D7o0pKEB.js                          1.91 kB │ gzip:   1.07 kB
dist/assets/ParentLayout-ZiPXN6DQ.js                         2.11 kB │ gzip:   1.25 kB
dist/assets/LearningCourses-C-RWh02l.js                      2.20 kB │ gzip:   1.29 kB
dist/assets/VocabularyDemo-MU3SJfGB.js                       2.28 kB │ gzip:   1.41 kB
dist/assets/SmartPractice-BXGRYhQN.js                        2.45 kB │ gzip:   1.45 kB
dist/assets/ManagementDashboard-DkD3l0g_.js                  2.47 kB │ gzip:   1.30 kB
dist/assets/login-Ctv0xgWz.js                                2.53 kB │ gzip:   1.56 kB
dist/assets/SpecialPractice-CY91uVcy.js                      2.67 kB │ gzip:   1.57 kB
dist/assets/InstallShortcutPrompt-CcCmhyQU.js                2.79 kB │ gzip:   1.77 kB
dist/assets/learning-coach-action-ClUFUdBm.js                2.90 kB │ gzip:   1.11 kB
dist/assets/teacher-workspace-context-DnjRKXn6.js            2.91 kB │ gzip:   1.29 kB
dist/assets/AdminLogin-CnI6qZa-.js                           2.91 kB │ gzip:   1.56 kB
dist/assets/collaboration-reminders-CQXU4IFJ.js              3.05 kB │ gzip:   1.01 kB
dist/assets/CollaborationReminders-Bff71Tc6.js               3.18 kB │ gzip:   1.69 kB
dist/assets/CollaborationReminders-CEJ2NZJN.js               3.38 kB │ gzip:   1.90 kB
dist/assets/LearningLesson-CmvyoSvY.js                       3.39 kB │ gzip:   1.88 kB
dist/assets/TaskRecovery-D7xfxWwV.js                         3.47 kB │ gzip:   2.01 kB
dist/assets/wrong-question-correction-Pn0Huz9m.js            3.47 kB │ gzip:   1.47 kB
dist/assets/CourseDetail-qftQqmfX.js                         3.50 kB │ gzip:   1.78 kB
dist/assets/CollaborationReminders-HlLDCest.js               3.87 kB │ gzip:   2.00 kB
dist/assets/KnowledgeLearningEntryDemo-DZ-jcXVM.js           3.88 kB │ gzip:   2.30 kB
dist/assets/LearningCourseDetail-w33dUCVr.js                 3.92 kB │ gzip:   2.08 kB
dist/assets/Dashboard-B1Foepzu.js                            4.15 kB │ gzip:   2.18 kB
dist/assets/TutorFeedbackReview-BRWXHVyU.js                  4.27 kB │ gzip:   2.33 kB
dist/assets/WrongBook-CVZeM1nz.js                            4.43 kB │ gzip:   2.02 kB
dist/assets/Students-Dar4wYPA.js                             4.53 kB │ gzip:   2.24 kB
dist/assets/LessonQuestionBank-MVdyJaFb.js                   4.55 kB │ gzip:   2.11 kB
dist/assets/PasswordLoginForm-zLlp3VhP.js                    4.74 kB │ gzip:   2.15 kB
dist/assets/PaperAssessmentUpload-CLkoClXt.js                4.77 kB │ gzip:   2.47 kB
dist/assets/StudyRecords-LEREETLS.js                         4.85 kB │ gzip:   2.24 kB
dist/assets/learning-assessment-OiD4fb8f.js                  4.87 kB │ gzip:   1.40 kB
dist/assets/photo-study-D5bMBJ5J.js                          4.88 kB │ gzip:   1.82 kB
dist/assets/TextbookManage-j6JUjsqk.js                       5.32 kB │ gzip:   2.24 kB
dist/assets/Notifications-C8nUyxOc.js                        5.45 kB │ gzip:   2.51 kB
dist/assets/SyncPractice-BAovT-7y.js                         5.50 kB │ gzip:   2.63 kB
dist/assets/SubjectManage-B0HZpm3z.js                        5.59 kB │ gzip:   2.29 kB
dist/assets/Notifications-42mn0LAu.js                        5.94 kB │ gzip:   2.78 kB
dist/assets/StudentProfileDrawer-HdCwe9Ia.js                 5.97 kB │ gzip:   2.85 kB
dist/assets/AiAssessmentDemo-CUlq58gk.js                     5.98 kB │ gzip:   3.29 kB
dist/assets/MyClasses-Bx-0-Sht.js                            5.99 kB │ gzip:   2.81 kB
dist/assets/student-account-DuRKfP3J.js                      6.10 kB │ gzip:   2.45 kB
dist/assets/ReviewDetail-COtq-QVP.js                         6.31 kB │ gzip:   2.80 kB
dist/assets/CourseLearningWorkspaceDemo-CpFkF9Rj.js          6.38 kB │ gzip:   3.28 kB
dist/assets/teacher-question-authoring-BJUIL-13.js           6.57 kB │ gzip:   2.11 kB
dist/assets/learning-report-eQydJSd_.js                      6.71 kB │ gzip:   2.64 kB
dist/assets/learning-materials-DPZB9eVA.js                   6.95 kB │ gzip:   1.96 kB
dist/assets/WrongQuestionSourceImage-CoSjZpKZ.js             6.96 kB │ gzip:   3.39 kB
dist/assets/student-DHSqr2P6.js                              7.52 kB │ gzip:   1.96 kB
dist/assets/Tokens-_BBdyszJ.js                               7.69 kB │ gzip:   4.36 kB
dist/assets/learner-course-journey-ELhkurEg.js               7.86 kB │ gzip:   2.14 kB
dist/assets/StudentLayout-BO2udYKj.js                        7.99 kB │ gzip:   3.60 kB
dist/assets/StudyAnalysis-Cu-t_ZMW.js                        7.99 kB │ gzip:   3.55 kB
dist/assets/Courses-D2bFQ_LH.js                              8.20 kB │ gzip:   3.58 kB
dist/assets/Analytics-D_IC7hPH.js                            8.39 kB │ gzip:   3.73 kB
dist/assets/Reviews-zXKyIC9Z.js                              8.39 kB │ gzip:   3.66 kB
dist/assets/LearningReportDetail-BtdHILW_.js                 8.58 kB │ gzip:   4.02 kB
dist/assets/AiQuestionBankConversationDemo-4h-C-lK1.js       8.71 kB │ gzip:   4.66 kB
dist/assets/Practice-BnRxW1e5.js                             8.83 kB │ gzip:   3.99 kB
dist/assets/VoiceInputAvailability-BeMR0LLz.js               9.35 kB │ gzip:   4.81 kB
dist/assets/VocabularyManage-DQrYtV9q.js                     9.56 kB │ gzip:   4.72 kB
dist/assets/teacher-task-v2-DEWe_n9y.js                      9.60 kB │ gzip:   2.90 kB
dist/assets/LearningCoachDemo-DJkYMt0Z.js                    9.63 kB │ gzip:   4.89 kB
dist/assets/PrivateAsset-Cy7vQvEM.js                         9.74 kB │ gzip:   4.91 kB
dist/assets/AppMainLayout-D1GKhdBT.js                       10.09 kB │ gzip:   4.45 kB
dist/assets/PaperAssessmentReview-DzCC-fHw.js               10.40 kB │ gzip:   4.35 kB
dist/assets/Prompts-B4LNl8Od.js                             10.52 kB │ gzip:   4.77 kB
dist/assets/register-DaNTi3pj.js                            10.77 kB │ gzip:   3.96 kB
dist/assets/Users-B-gYTM_z.js                               10.89 kB │ gzip:   4.41 kB
dist/assets/teaching-reviews-Cy27sLIz.js                    10.93 kB │ gzip:   3.22 kB
dist/assets/GradeManage-CkIEowxv.js                         11.55 kB │ gzip:   4.31 kB
dist/assets/learning-insight-Dj-OQLXy.js                    11.59 kB │ gzip:   3.38 kB
dist/assets/Profile-DSLLXTJX.js                             12.21 kB │ gzip:   4.57 kB
dist/assets/TestCenter-CnxCYqin.js                          12.55 kB │ gzip:   5.45 kB
dist/assets/VocabularyProgressMap-BkRk3RhS.js               13.26 kB │ gzip:   5.72 kB
dist/assets/VocabularyCoachIntegratedDemo-D5wIIoT3.js       13.72 kB │ gzip:   6.85 kB
dist/assets/LearningHomeDemo-CuXQc6wW.js                    13.98 kB │ gzip:   6.88 kB
dist/assets/Questions-Dh73IZnH.js                           14.45 kB │ gzip:   5.49 kB
dist/assets/Report-BDx0s7Uv.js                              14.82 kB │ gzip:   5.46 kB
dist/assets/SelfDirectedLearning-D4LRFREw.js                16.25 kB │ gzip:   6.77 kB
dist/assets/Profile-CzkXsjkY.js                             16.45 kB │ gzip:   6.59 kB
dist/assets/Classes-tZF9uN6R.js                             16.64 kB │ gzip:   5.35 kB
dist/assets/TeacherLayout-CPZej9dq.js                       16.86 kB │ gzip:   4.24 kB
dist/assets/index-3jWYzmph.js                               18.13 kB │ gzip:   7.64 kB
dist/assets/ProgressReport-C9FGPxNa.js                      20.57 kB │ gzip:   8.13 kB
dist/assets/ProductAnalytics-wRpIlPF0.js                    21.30 kB │ gzip:   9.14 kB
dist/assets/PaperAssessments-DsHvMLAk.js                    21.84 kB │ gzip:   7.35 kB
dist/assets/LessonPractice-DjiF0wN2.js                      24.99 kB │ gzip:   8.04 kB
dist/assets/LessonFiveStep-BqaqdX1l.js                      25.04 kB │ gzip:   8.85 kB
dist/assets/PhotoSessionCoach-y1JlJsHL.js                   25.53 kB │ gzip:   9.99 kB
dist/assets/AiTeacherV2-B_0DqRQA.js                         26.43 kB │ gzip:   9.99 kB
dist/assets/aiCoachQuestion-DVACN0e0.js                     27.72 kB │ gzip:  11.62 kB
dist/assets/VocabularyCoach-Dw7wPoQ5.js                     33.38 kB │ gzip:  11.51 kB
dist/assets/TestManagement-khOhJSsf.js                      34.79 kB │ gzip:  12.74 kB
dist/assets/Projects-BQSeT45e.js                            36.16 kB │ gzip:  10.88 kB
dist/assets/TextbookKnowledgeReview-DKnmZCnc.js             36.31 kB │ gzip:  13.44 kB
dist/assets/WrongQuestionCoach-CdLPSd2w.js                  37.95 kB │ gzip:  14.08 kB
dist/assets/Dashboard-DtoMcpg_.js                           38.67 kB │ gzip:  12.37 kB
dist/assets/LessonView-CRmtDeLr.js                          41.02 kB │ gzip:  17.18 kB
dist/assets/Tasks-DyJaXXpL.js                               42.30 kB │ gzip:  13.89 kB
dist/assets/WrongBook-DO7S-1c_.js                           45.28 kB │ gzip:  15.34 kB
dist/assets/KnowledgeBase-D_kclqt4.js                       51.07 kB │ gzip:  16.85 kB
dist/assets/CourseLibrary-gsm-HxWA.js                       58.97 kB │ gzip:  16.84 kB
dist/assets/AiModelManage-0Fo_Xdfs.js                       63.60 kB │ gzip:  22.87 kB
dist/assets/PhotoStudyEntry-wwze_J64.js                    110.78 kB │ gzip:  34.11 kB
dist/assets/richMarkdown-Baiy3JYv.js                       153.38 kB │ gzip:  68.46 kB
dist/assets/AiTeacher-ClvpyCwS.js                          162.39 kB │ gzip:  54.69 kB
dist/assets/katex-1DpKqLSe.js                              257.62 kB │ gzip:  77.53 kB
dist/assets/index-DiNlVSLA.js                            1,193.43 kB │ gzip: 398.45 kB

(!) Some chunks are larger than 500 kB after minification. Consider:
- Using dynamic import() to code-split the application
- Use build.rollupOptions.output.manualChunks to improve chunking: https://rollupjs.org/configuration-options/#output-manualchunks
- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.
✓ built in 4.71s
````
<!-- END RAW .runtime/local-ci/20261007-224138-92217/frontend-build.log -->

</details>

<details>
<summary>artifacts/core-learning/browser.json（171 bytes）</summary>

<!-- BEGIN RAW artifacts/core-learning/browser.json -->
````json
{
  "name": "browser",
  "status": 0,
  "signal": null,
  "tests": 260,
  "passed": 260,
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
<summary>artifacts/core-learning/browser.log（57117 bytes）</summary>

<!-- BEGIN RAW artifacts/core-learning/browser.log -->
````text
TAP version 13
# Subtest: AI 教练题卡只展示第一道结构题，并把题干和选项渲染成 KaTeX
ok 1 - AI 教练题卡只展示第一道结构题，并把题干和选项渲染成 KaTeX
  ---
  duration_ms: 1053.17275
  type: 'test'
  ...
# Subtest: 重复选择题只显示卡片并可提交刷新（1280px）
ok 2 - 重复选择题只显示卡片并可提交刷新（1280px）
  ---
  duration_ms: 839.6815
  type: 'test'
  ...
# Subtest: 重复选择题只显示卡片并可提交刷新（390px）
ok 3 - 重复选择题只显示卡片并可提交刷新（390px）
  ---
  duration_ms: 831.308375
  type: 'test'
  ...
# Subtest: 普通 AI 教练入口有历史记录时仍展示欢迎页，历史链接正常恢复
ok 4 - 普通 AI 教练入口有历史记录时仍展示欢迎页，历史链接正常恢复
  ---
  duration_ms: 787.766542
  type: 'test'
  ...
# Subtest: 知识点深链在学科列表为空时仍只创建一次对应会话
ok 5 - 知识点深链在学科列表为空时仍只创建一次对应会话
  ---
  duration_ms: 625.652375
  type: 'test'
  ...
# Subtest: 无匹配教材范围时保留知识点 URL 并给出可重试提示
ok 6 - 无匹配教材范围时保留知识点 URL 并给出可重试提示
  ---
  duration_ms: 642.29225
  type: 'test'
  ...
# Subtest: AI 教练 single_choice 题卡提交并在刷新后保留作答
ok 7 - AI 教练 single_choice 题卡提交并在刷新后保留作答
  ---
  duration_ms: 773.702875
  type: 'test'
  ...
# Subtest: AI 教练 fill_blank 题卡提交并在刷新后保留作答
ok 8 - AI 教练 fill_blank 题卡提交并在刷新后保留作答
  ---
  duration_ms: 1313.398
  type: 'test'
  ...
# Subtest: 相同题目编号只恢复对应消息的答案，提交与刷新不串题
ok 9 - 相同题目编号只恢复对应消息的答案，提交与刷新不串题
  ---
  duration_ms: 899.040875
  type: 'test'
  ...
# Subtest: 聊天完成事件保留回答身份，显示反馈入口且不触发备用请求
ok 10 - 聊天完成事件保留回答身份，显示反馈入口且不触发备用请求
  ---
  duration_ms: 734.862792
  type: 'test'
  ...
# Subtest: AI 教练一轮回答只上报耗时与关联编号，上报失败不改变回答
ok 11 - AI 教练一轮回答只上报耗时与关联编号，上报失败不改变回答
  ---
  duration_ms: 697.909208
  type: 'test'
  ...
# Subtest: 首次提问把创建会话计入同一轮等待
ok 12 - 首次提问把创建会话计入同一轮等待
  ---
  duration_ms: 721.249208
  type: 'test'
  ...
# Subtest: 完成回答直接使用消息身份且不再查询历史：901
ok 13 - 完成回答直接使用消息身份且不再查询历史：901
  ---
  duration_ms: 918.699125
  type: 'test'
  ...
# Subtest: 完成回答直接使用消息身份且不再查询历史：missing
ok 14 - 完成回答直接使用消息身份且不再查询历史：missing
  ---
  duration_ms: 929.798666
  type: 'test'
  ...
# Subtest: 完成回答直接使用消息身份且不再查询历史：-1
ok 15 - 完成回答直接使用消息身份且不再查询历史：-1
  ---
  duration_ms: 971.187125
  type: 'test'
  ...
# Subtest: 完成后的消息身份不会影响下一轮生成状态
ok 16 - 完成后的消息身份不会影响下一轮生成状态
  ---
  duration_ms: 885.302166
  type: 'test'
  ...
# Subtest: 普通聊天断流显示未完成且不自动重发：空流
ok 17 - 普通聊天断流显示未完成且不自动重发：空流
  ---
  duration_ms: 739.239834
  type: 'test'
  ...
# Subtest: 普通聊天断流显示未完成且不自动重发：部分文字
ok 18 - 普通聊天断流显示未完成且不自动重发：部分文字
  ---
  duration_ms: 694.869167
  type: 'test'
  ...
# Subtest: 跨标签切换身份后，旧 AI 教练页会重新校验会话而不拿新身份请求学生资源
ok 19 - 跨标签切换身份后，旧 AI 教练页会重新校验会话而不拿新身份请求学生资源
  ---
  duration_ms: 866.436958
  type: 'test'
  ...
# Subtest: 切换历史会话后旧响应不能覆盖消息、模型与教材
ok 20 - 切换历史会话后旧响应不能覆盖消息、模型与教材
  ---
  duration_ms: 873.500625
  type: 'test'
  ...
# Subtest: 项目草稿切换历史后仍可恢复并以原项目创建和刷新会话
ok 21 - 项目草稿切换历史后仍可恢复并以原项目创建和刷新会话
  ---
  duration_ms: 1457.635
  type: 'test'
  ...
# Subtest: 页面切换老师保留失败前模型并按既有协议重试成功
ok 22 - 页面切换老师保留失败前模型并按既有协议重试成功
  ---
  duration_ms: 730.169416
  type: 'test'
  ...
# Subtest: 对话列表 rename 保持草稿并允许继续发送
ok 23 - 对话列表 rename 保持草稿并允许继续发送
  ---
  duration_ms: 798.348959
  type: 'test'
  ...
# Subtest: 对话列表 delete-other 保持草稿并允许继续发送
ok 24 - 对话列表 delete-other 保持草稿并允许继续发送
  ---
  duration_ms: 852.409958
  type: 'test'
  ...
# Subtest: 对话列表 delete-current 保持草稿并允许继续发送
ok 25 - 对话列表 delete-current 保持草稿并允许继续发送
  ---
  duration_ms: 816.625959
  type: 'test'
  ...
# Subtest: 对话列表 clear 保持草稿并允许继续发送
ok 26 - 对话列表 clear 保持草稿并允许继续发送
  ---
  duration_ms: 812.136708
  type: 'test'
  ...
# Subtest: 历史模块按最近页打开，更早页失败可重试且不重复消息或跳动阅读位置
ok 27 - 历史模块按最近页打开，更早页失败可重试且不重复消息或跳动阅读位置
  ---
  duration_ms: 727.353667
  type: 'test'
  ...
# Subtest: 教材模块在空会话更新教材
ok 28 - 教材模块在空会话更新教材
  ---
  duration_ms: 777.435083
  type: 'test'
  ...
# Subtest: 教材模块在有历史时新建对话
ok 29 - 教材模块在有历史时新建对话
  ---
  duration_ms: 712.548791
  type: 'test'
  ...
# Subtest: 草稿模块将上传附件与文字保留在所属会话
ok 30 - 草稿模块将上传附件与文字保留在所属会话
  ---
  duration_ms: 1050.459709
  type: 'test'
  ...
# Subtest: 加载更早消息后，题卡草稿仍属于原题并可提交
ok 31 - 加载更早消息后，题卡草稿仍属于原题并可提交
  ---
  duration_ms: 735.558625
  type: 'test'
  ...
# Subtest: 项目草稿指令在切换与默认更新后保持语义：undefined
ok 32 - 项目草稿指令在切换与默认更新后保持语义：undefined
  ---
  duration_ms: 1109.332542
  type: 'test'
  ...
# Subtest: 项目草稿指令在切换与默认更新后保持语义：null
ok 33 - 项目草稿指令在切换与默认更新后保持语义：null
  ---
  duration_ms: 1507.920625
  type: 'test'
  ...
# Subtest: 项目草稿指令在切换与默认更新后保持语义：只给提示，不直接给答案
ok 34 - 项目草稿指令在切换与默认更新后保持语义：只给提示，不直接给答案
  ---
  duration_ms: 1549.83625
  type: 'test'
  ...
# Subtest: 连接恢复只在页面数据刷新成功后提示，手动重试可恢复
ok 35 - 连接恢复只在页面数据刷新成功后提示，手动重试可恢复
  ---
  duration_ms: 686.53175
  type: 'test'
  ...
# Subtest: 首次健康请求未完成时离开页面，不会在迟到响应后恢复轮询
ok 36 - 首次健康请求未完成时离开页面，不会在迟到响应后恢复轮询
  ---
  duration_ms: 1002.460708
  type: 'test'
  ...
# Subtest: 连接恢复继续失败的会话深链：list ?session=31
ok 37 - 连接恢复继续失败的会话深链：list ?session=31
  ---
  duration_ms: 719.617542
  type: 'test'
  ...
# Subtest: 连接恢复继续失败的会话深链：messages ?session=31
ok 38 - 连接恢复继续失败的会话深链：messages ?session=31
  ---
  duration_ms: 661.054834
  type: 'test'
  ...
# Subtest: 连接恢复继续失败的会话深链：list ?chatSession=31
ok 39 - 连接恢复继续失败的会话深链：list ?chatSession=31
  ---
  duration_ms: 663.969084
  type: 'test'
  ...
# Subtest: 迟到的连接恢复不抢占新建草稿
ok 40 - 迟到的连接恢复不抢占新建草稿
  ---
  duration_ms: 866.846
  type: 'test'
  ...
# Subtest: 预览关闭后打开历史来源：旧附件不串内容且完整传递文档版本
ok 41 - 预览关闭后打开历史来源：旧附件不串内容且完整传递文档版本
  ---
  duration_ms: 1024.800833
  type: 'test'
  ...
# Subtest: AI 教练按住空格录音，松开经真实 multipart 上传回填草稿
ok 42 - AI 教练按住空格录音，松开经真实 multipart 上传回填草稿
  ---
  duration_ms: 3883.820542
  type: 'test'
  ...
# Subtest: 录音光晕 320x844px 保留松手转写与减少动态效果
ok 43 - 录音光晕 320x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 2885.804292
  type: 'test'
  ...
# Subtest: 录音光晕 390x844px 保留松手转写与减少动态效果
ok 44 - 录音光晕 390x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1567.090333
  type: 'test'
  ...
# Subtest: 录音光晕 767x844px 保留松手转写与减少动态效果
ok 45 - 录音光晕 767x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1546.177542
  type: 'test'
  ...
# Subtest: 录音光晕 768x844px 保留松手转写与减少动态效果
ok 46 - 录音光晕 768x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1408.004583
  type: 'test'
  ...
# Subtest: 录音光晕 769x844px 保留松手转写与减少动态效果
ok 47 - 录音光晕 769x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1218.434042
  type: 'test'
  ...
# Subtest: 录音光晕 1440x844px 保留松手转写与减少动态效果
ok 48 - 录音光晕 1440x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1171.556459
  type: 'test'
  ...
# Subtest: 录音光晕 768x390px 保留松手转写与减少动态效果
ok 49 - 录音光晕 768x390px 保留松手转写与减少动态效果
  ---
  duration_ms: 1409.889958
  type: 'test'
  ...
# Subtest: AI 教练公式排版 ordinary：独立公式、结论框和窄屏滚动
ok 50 - AI 教练公式排版 ordinary：独立公式、结论框和窄屏滚动
  ---
  duration_ms: 1184.168542
  type: 'test'
  ...
# Subtest: AI 教练公式排版 wrong：独立公式、结论框和窄屏滚动
ok 51 - AI 教练公式排版 wrong：独立公式、结论框和窄屏滚动
  ---
  duration_ms: 954.187333
  type: 'test'
  ...
# Subtest: desktop legacy solve preserves direct answer new old-link upload
ok 52 - desktop legacy solve preserves direct answer new old-link upload
  ---
  duration_ms: 746.012125
  type: 'test'
  ...
# Subtest: desktop legacy solve preserves direct answer restored v1 batch
ok 53 - desktop legacy solve preserves direct answer restored v1 batch
  ---
  duration_ms: 586.65675
  type: 'test'
  ...
# Subtest: batch restore transient failure retries original solve
ok 54 - batch restore transient failure retries original solve
  ---
  duration_ms: 735.215708
  type: 'test'
  ...
# Subtest: batch restore transient failure retries original teacher
ok 55 - batch restore transient failure retries original teacher
  ---
  duration_ms: 659.649917
  type: 'test'
  ...
# Subtest: 引导学习在桌面和手机上保留长对话、讲解顺序与输入草稿
ok 56 - 引导学习在桌面和手机上保留长对话、讲解顺序与输入草稿
  ---
  duration_ms: 970.909334
  type: 'test'
  ...
# Subtest: 引导学习请求失败时保留输入草稿
ok 57 - 引导学习请求失败时保留输入草稿
  ---
  duration_ms: 629.646375
  type: 'test'
  ...
# Subtest: 引导学习首题、讲解和提示都作为连续对话消息出现
ok 58 - 引导学习首题、讲解和提示都作为连续对话消息出现
  ---
  duration_ms: 768.48125
  type: 'test'
  ...
# Subtest: 引导学习在加载、空结果、失败重试和全部完成时始终保留课程返回入口
ok 59 - 引导学习在加载、空结果、失败重试和全部完成时始终保留课程返回入口
  ---
  duration_ms: 2122.578
  type: 'test'
  ...
# Subtest: 没有结构化知识点的课时自动进入带课文上下文的 AI 教练
ok 60 - 没有结构化知识点的课时自动进入带课文上下文的 AI 教练
  ---
  duration_ms: 702.826292
  type: 'test'
  ...
# Subtest: 课文读取期间改选新草稿，旧课时不得创建、发送或覆盖草稿
ok 61 - 课文读取期间改选新草稿，旧课时不得创建、发送或覆盖草稿
  ---
  duration_ms: 1002.168208
  type: 'test'
  ...
# Subtest: 错题本首屏加载失败可重试，窄屏和桌面各自保留入口
ok 62 - 错题本首屏加载失败可重试，窄屏和桌面各自保留入口
  ---
  duration_ms: 1321.173208
  type: 'test'
  ...
# Subtest: 手机错题首屏拍照、状态、学科分本，进入列表后点题学习
ok 63 - 手机错题首屏拍照、状态、学科分本，进入列表后点题学习
  ---
  duration_ms: 2263.19025
  type: 'test'
  ...
# Subtest: 手机默认进入 AI 教练，四栏按教练、错题本、工具、我的排列
ok 64 - 手机默认进入 AI 教练，四栏按教练、错题本、工具、我的排列
  ---
  duration_ms: 962.839625
  type: 'test'
  ...
# Subtest: 手机从官网进入独立四栏首页，游客登录后不返回旧体验布局
ok 65 - 手机从官网进入独立四栏首页，游客登录后不返回旧体验布局
  ---
  duration_ms: 1930.617
  type: 'test'
  ...
# Subtest: 手机四栏与拍题入口复用最新流程，桌面仍为今日学习
ok 66 - 手机四栏与拍题入口复用最新流程，桌面仍为今日学习
  ---
  duration_ms: 1509.652167
  type: 'test'
  ...
# Subtest: 手机多图自动框选、点题核对与明确收录保持原图和刷新恢复可用
ok 67 - 手机多图自动框选、点题核对与明确收录保持原图和刷新恢复可用
  ---
  duration_ms: 2651.020292
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 320 garden
ok 68 - boxed review to original study, draft isolation and scrolling 320 garden
  ---
  duration_ms: 2361.772
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 390 garden
ok 69 - boxed review to original study, draft isolation and scrolling 390 garden
  ---
  duration_ms: 3457.43025
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 430 garden
ok 70 - boxed review to original study, draft isolation and scrolling 430 garden
  ---
  duration_ms: 2120.329459
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1024 garden
ok 71 - boxed review to original study, draft isolation and scrolling 1024 garden
  ---
  duration_ms: 1706.49825
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1440 garden
ok 72 - boxed review to original study, draft isolation and scrolling 1440 garden
  ---
  duration_ms: 1660.664459
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 320 smart-blue
ok 73 - boxed review to original study, draft isolation and scrolling 320 smart-blue
  ---
  duration_ms: 2174.278542
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 390 smart-blue
ok 74 - boxed review to original study, draft isolation and scrolling 390 smart-blue
  ---
  duration_ms: 2036.271458
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 430 smart-blue
ok 75 - boxed review to original study, draft isolation and scrolling 430 smart-blue
  ---
  duration_ms: 2159.123917
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1024 smart-blue
ok 76 - boxed review to original study, draft isolation and scrolling 1024 smart-blue
  ---
  duration_ms: 1619.906083
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1440 smart-blue
ok 77 - boxed review to original study, draft isolation and scrolling 1440 smart-blue
  ---
  duration_ms: 1620.563709
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 320
ok 78 - single intake card reaches existing review and four-step route without repeat recognition 320
  ---
  duration_ms: 885.407959
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 390
ok 79 - single intake card reaches existing review and four-step route without repeat recognition 390
  ---
  duration_ms: 840.311542
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 430
ok 80 - single intake card reaches existing review and four-step route without repeat recognition 430
  ---
  duration_ms: 944.205375
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 1024
ok 81 - single intake card reaches existing review and four-step route without repeat recognition 1024
  ---
  duration_ms: 794.381875
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and four-step route without repeat recognition 1440
ok 82 - single intake card reaches existing review and four-step route without repeat recognition 1440
  ---
  duration_ms: 814.191833
  type: 'test'
  ...
# Subtest: source page order capture page switching preserves original source order
ok 83 - source page order capture page switching preserves original source order
  ---
  duration_ms: 780.086333
  type: 'test'
  ...
# Subtest: source page order locked after recognition with region reading order retained
ok 84 - source page order locked after recognition with region reading order retained
  ---
  duration_ms: 720.617333
  type: 'test'
  ...
# Subtest: explicit collection followed by protected merge and automatic recognition retains successor review workspace
ok 85 - explicit collection followed by protected merge and automatic recognition retains successor review workspace
  ---
  duration_ms: 3427.448958
  type: 'test'
  ...
# Subtest: consecutive coordinate edits retain region 2 after each saved batch response
ok 86 - consecutive coordinate edits retain region 2 after each saved batch response
  ---
  duration_ms: 904.809833
  type: 'test'
  ...
# Subtest: adding a sorted-first region selects the new candidate and leaves four originals intact
ok 87 - adding a sorted-first region selects the new candidate and leaves four originals intact
  ---
  duration_ms: 664.132042
  type: 'test'
  ...
# Subtest: exclude wrong cropped region editable
ok 88 - exclude wrong cropped region editable
  ---
  duration_ms: 898.96875
  type: 'test'
  ...
# Subtest: exclude wrong cropped region learned
ok 89 - exclude wrong cropped region learned
  ---
  duration_ms: 665.326416
  type: 'test'
  ...
# Subtest: exclude wrong cropped region collected
ok 90 - exclude wrong cropped region collected
  ---
  duration_ms: 659.69
  type: 'test'
  ...
# Subtest: independent photo session route loads math styles and hides accessible MathML visually
ok 91 - independent photo session route loads math styles and hides accessible MathML visually
  ---
  duration_ms: 662.157291
  type: 'test'
  ...
# Subtest: 拍题会话两端专注学习，返回错题本后恢复主导航
ok 92 - 拍题会话两端专注学习，返回错题本后恢复主导航
  ---
  duration_ms: 2681.377
  type: 'test'
  ...
# Subtest: 核对后的 guide 自动生成一次学习地图，delta 在地图内展示，恢复缓存不再请求
ok 93 - 核对后的 guide 自动生成一次学习地图，delta 在地图内展示，恢复缓存不再请求
  ---
  duration_ms: 738.393917
  type: 'test'
  ...
# Subtest: 拍题独立学习保存的几何图关系完整，直接恢复 1440
ok 94 - 拍题独立学习保存的几何图关系完整，直接恢复 1440
  ---
  duration_ms: 844.242917
  type: 'test'
  ...
# Subtest: 拍题独立学习保存的几何图关系完整，SSE完成后重载 390
ok 95 - 拍题独立学习保存的几何图关系完整，SSE完成后重载 390
  ---
  duration_ms: 836.561208
  type: 'test'
  ...
# Subtest: 已保存地图、本地未确认请求、待处理练习、历史和非 guide 不自动生成
ok 96 - 已保存地图、本地未确认请求、待处理练习、历史和非 guide 不自动生成
  ---
  duration_ms: 1736.106875
  type: 'test'
  ...
# Subtest: 读取失败不发地图请求，首次成功重试读取后才自动生成
ok 97 - 读取失败不发地图请求，首次成功重试读取后才自动生成
  ---
  duration_ms: 587.154791
  type: 'test'
  ...
# Subtest: 地图失败后保留显式重试，同步进度不循环自动发起
ok 98 - 地图失败后保留显式重试，同步进度不循环自动发起
  ---
  duration_ms: 769.93975
  type: 'test'
  ...
# Subtest: 主动停止地图、重试和离开页面均不会接受旧流的迟到结果
ok 99 - 主动停止地图、重试和离开页面均不会接受旧流的迟到结果
  ---
  duration_ms: 783.401333
  type: 'test'
  ...
# Subtest: 只隐藏首条准确默认介绍，真实历史与朗读原消息编号保留
ok 100 - 只隐藏首条准确默认介绍，真实历史与朗读原消息编号保留
  ---
  duration_ms: 1025.187625
  type: 'test'
  ...
# Subtest: 登录失效清除持久化会话并取消地图，不接受旧账号流结果
ok 101 - 登录失效清除持久化会话并取消地图，不接受旧账号流结果
  ---
  duration_ms: 767.304709
  type: 'test'
  ...
# Subtest: pending source can be checked immediately and keeps original loading while teacher waits
ok 102 - pending source can be checked immediately and keeps original loading while teacher waits
  ---
  duration_ms: 2068.884625
  type: 'test'
  ...
# Subtest: same revision reference refresh preserves checks and dirty text, a user save still clears checks
ok 103 - same revision reference refresh preserves checks and dirty text, a user save still clears checks
  ---
  duration_ms: 1645.54725
  type: 'test'
  ...
# Subtest: collection remains disabled until a same revision complete reference arrives
ok 104 - collection remains disabled until a same revision complete reference arrives
  ---
  duration_ms: 1667.882834
  type: 'test'
  ...
# Subtest: final learning after title edit accepts source-ready recheck and reuses answer-only work
ok 105 - final learning after title edit accepts source-ready recheck and reuses answer-only work
  ---
  duration_ms: 811.077208
  type: 'test'
  ...
# Subtest: final learning after userAnswer edit accepts source-ready recheck and reuses answer-only work
ok 106 - final learning after userAnswer edit accepts source-ready recheck and reuses answer-only work
  ---
  duration_ms: 697.426708
  type: 'test'
  ...
# Subtest: a delayed old batch poll is single-flight and cannot replace the newly selected batch
ok 107 - a delayed old batch poll is single-flight and cannot replace the newly selected batch
  ---
  duration_ms: 2941.0455
  type: 'test'
  ...
# Subtest: a final collection edit rechecks the complete source and lets the same collect action wait for its reference
ok 108 - a final collection edit rechecks the complete source and lets the same collect action wait for its reference
  ---
  duration_ms: 1680.181125
  type: 'test'
  ...
# Subtest: a cancelled navigation resumes current reference polling
ok 109 - a cancelled navigation resumes current reference polling
  ---
  duration_ms: 1711.164875
  type: 'test'
  ...
# Subtest: phone camera stays open when a pending reference poll returns and later completes
ok 110 - phone camera stays open when a pending reference poll returns and later completes
  ---
  duration_ms: 2902.379167
  type: 'test'
  ...
# Subtest: failed reference keeps unedited collection disabled but a source edit can use the original final action
ok 111 - failed reference keeps unedited collection disabled but a source edit can use the original final action
  ---
  duration_ms: 1753.329167
  type: 'test'
  ...
# Subtest: new WrongBook capture defaults to solving before and after choosing a notebook
ok 112 - new WrongBook capture defaults to solving before and after choosing a notebook
  ---
  duration_ms: 1030.404208
  type: 'test'
  ...
# Subtest: WrongBook notebook survives teacher upload and collection selected
ok 113 - WrongBook notebook survives teacher upload and collection selected
  ---
  duration_ms: 1120.220292
  type: 'test'
  ...
# Subtest: WrongBook notebook survives teacher upload and collection unselected
ok 114 - WrongBook notebook survives teacher upload and collection unselected
  ---
  duration_ms: 1135.642375
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification desktop
ok 115 - two-entry acquisition and explicit verification desktop
  ---
  duration_ms: 1362.86525
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification mobile
ok 116 - two-entry acquisition and explicit verification mobile
  ---
  duration_ms: 1594.482833
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification teacher-desktop
ok 117 - two-entry acquisition and explicit verification teacher-desktop
  ---
  duration_ms: 1155.8
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification teacher-mobile
ok 118 - two-entry acquisition and explicit verification teacher-mobile
  ---
  duration_ms: 1200.338792
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification manual-desktop
ok 119 - two-entry acquisition and explicit verification manual-desktop
  ---
  duration_ms: 1079.422166
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification manual-mobile
ok 120 - two-entry acquisition and explicit verification manual-mobile
  ---
  duration_ms: 1128.517959
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification single-desktop
ok 121 - two-entry acquisition and explicit verification single-desktop
  ---
  duration_ms: 1122.291167
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification single-mobile
ok 122 - two-entry acquisition and explicit verification single-mobile
  ---
  duration_ms: 1160.820208
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification incomplete-desktop
ok 123 - two-entry acquisition and explicit verification incomplete-desktop
  ---
  duration_ms: 1255.340709
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification incomplete-mobile
ok 124 - two-entry acquisition and explicit verification incomplete-mobile
  ---
  duration_ms: 1234.253333
  type: 'test'
  ...
# Subtest: single uploaded question recognizes automatically and enters the independent learning route only after review
ok 125 - single uploaded question recognizes automatically and enters the independent learning route only after review
  ---
  duration_ms: 1132.888084
  type: 'test'
  ...
# Subtest: all upload sources restore the same learning session before collection
ok 126 - all upload sources restore the same learning session before collection
  ---
  duration_ms: 6811.074042
  type: 'test'
  ...
# Subtest: all upload sources restore the same learning session after collection
ok 127 - all upload sources restore the same learning session after collection
  ---
  duration_ms: 6969.967333
  type: 'test'
  ...
# Subtest: automatic crop layout desktop 1 images
ok 128 - automatic crop layout desktop 1 images
  ---
  duration_ms: 1368.899667
  type: 'test'
  ...
# Subtest: automatic crop layout desktop 3 images
ok 129 - automatic crop layout desktop 3 images
  ---
  duration_ms: 1482.158875
  type: 'test'
  ...
# Subtest: automatic crop layout mobile 1 images
ok 130 - automatic crop layout mobile 1 images
  ---
  duration_ms: 1371.342625
  type: 'test'
  ...
# Subtest: automatic crop layout mobile 3 images
ok 131 - automatic crop layout mobile 3 images
  ---
  duration_ms: 1705.529291
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 1440
ok 132 - synthetic geometry source survives recognition, editing and original study 1440
  ---
  duration_ms: 831.090291
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 390
ok 133 - synthetic geometry source survives recognition, editing and original study 390
  ---
  duration_ms: 929.266
  type: 'test'
  ...
# Subtest: synthetic chart source survives recognition, editing and original study 1440
ok 134 - synthetic chart source survives recognition, editing and original study 1440
  ---
  duration_ms: 841.728917
  type: 'test'
  ...
# Subtest: synthetic chart source survives recognition, editing and original study 390
ok 135 - synthetic chart source survives recognition, editing and original study 390
  ---
  duration_ms: 856.317209
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 390 missing essential diagram
ok 136 - synthetic geometry source survives recognition, editing and original study 390 missing essential diagram
  ---
  duration_ms: 617.978708
  type: 'test'
  ...
# Subtest: simple photo review teacher 320x700
ok 137 - simple photo review teacher 320x700
  ---
  duration_ms: 787.451
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844
ok 138 - simple photo review teacher 390x844
  ---
  duration_ms: 796.997792
  type: 'test'
  ...
# Subtest: simple photo review teacher 667x375
ok 139 - simple photo review teacher 667x375
  ---
  duration_ms: 893.504583
  type: 'test'
  ...
# Subtest: simple photo review teacher 1440x900
ok 140 - simple photo review teacher 1440x900
  ---
  duration_ms: 782.064375
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 missing material remains blocked
ok 141 - simple photo review teacher 390x844 missing material remains blocked
  ---
  duration_ms: 719.182416
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 missing model evidence remains blocked
ok 142 - simple photo review teacher 390x844 missing model evidence remains blocked
  ---
  duration_ms: 607.933875
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck changed cannot infer confirmation
ok 143 - simple photo review teacher 390x844 edited recheck changed cannot infer confirmation
  ---
  duration_ms: 728.772834
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck incomplete cannot infer confirmation
ok 144 - simple photo review teacher 390x844 edited recheck incomplete cannot infer confirmation
  ---
  duration_ms: 799.4645
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck failed cannot infer confirmation
ok 145 - simple photo review teacher 390x844 edited recheck failed cannot infer confirmation
  ---
  duration_ms: 696.999041
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck rejected cannot infer confirmation
ok 146 - simple photo review teacher 390x844 edited recheck rejected cannot infer confirmation
  ---
  duration_ms: 801.223584
  type: 'test'
  ...
# Subtest: simple photo review collect 320x700
ok 147 - simple photo review collect 320x700
  ---
  duration_ms: 798.043459
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844
ok 148 - simple photo review collect 390x844
  ---
  duration_ms: 734.960041
  type: 'test'
  ...
# Subtest: simple photo review collect 667x375
ok 149 - simple photo review collect 667x375
  ---
  duration_ms: 751.999875
  type: 'test'
  ...
# Subtest: simple photo review collect 1440x900
ok 150 - simple photo review collect 1440x900
  ---
  duration_ms: 768.438
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 missing material remains blocked
ok 151 - simple photo review collect 390x844 missing material remains blocked
  ---
  duration_ms: 678.870167
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 missing model evidence remains blocked
ok 152 - simple photo review collect 390x844 missing model evidence remains blocked
  ---
  duration_ms: 720.763083
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck changed cannot infer confirmation
ok 153 - simple photo review collect 390x844 edited recheck changed cannot infer confirmation
  ---
  duration_ms: 730.410166
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck incomplete cannot infer confirmation
ok 154 - simple photo review collect 390x844 edited recheck incomplete cannot infer confirmation
  ---
  duration_ms: 738.361542
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck failed cannot infer confirmation
ok 155 - simple photo review collect 390x844 edited recheck failed cannot infer confirmation
  ---
  duration_ms: 779.255584
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck rejected cannot infer confirmation
ok 156 - simple photo review collect 390x844 edited recheck rejected cannot infer confirmation
  ---
  duration_ms: 770.693792
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions complete
ok 157 - one final collection action saves every dirty text before rechecking selected questions complete
  ---
  duration_ms: 879.515625
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions second-incomplete
ok 158 - one final collection action saves every dirty text before rechecking selected questions second-incomplete
  ---
  duration_ms: 919.077
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions second-unselected
ok 159 - one final collection action saves every dirty text before rechecking selected questions second-unselected
  ---
  duration_ms: 889.7455
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 320 selected
ok 160 - compact collection keeps notebook and durable receipt 320 selected
  ---
  duration_ms: 1111.872292
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 selected
ok 161 - compact collection keeps notebook and durable receipt 390 selected
  ---
  duration_ms: 1138.312083
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 430 selected
ok 162 - compact collection keeps notebook and durable receipt 430 selected
  ---
  duration_ms: 1132.707209
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 1024 selected
ok 163 - compact collection keeps notebook and durable receipt 1024 selected
  ---
  duration_ms: 1114.716584
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 1440 selected
ok 164 - compact collection keeps notebook and durable receipt 1440 selected
  ---
  duration_ms: 928.820292
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 partial
ok 165 - compact collection keeps notebook and durable receipt 390 partial
  ---
  duration_ms: 845.934958
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 all
ok 166 - compact collection keeps notebook and durable receipt 390 all
  ---
  duration_ms: 819.054084
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 read-failed
ok 167 - compact collection keeps notebook and durable receipt 390 read-failed
  ---
  duration_ms: 1103.316167
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1440x600
ok 168 - multi-question review scroll reaches editing and collection 1440x600
  ---
  duration_ms: 1951.212625
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1024x768
ok 169 - multi-question review scroll reaches editing and collection 1024x768
  ---
  duration_ms: 1809.712208
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 320x700
ok 170 - multi-question review scroll reaches editing and collection 320x700
  ---
  duration_ms: 1573.3245
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 390x844
ok 171 - multi-question review scroll reaches editing and collection 390x844
  ---
  duration_ms: 1751.40825
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 430x844
ok 172 - multi-question review scroll reaches editing and collection 430x844
  ---
  duration_ms: 1339.933209
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 667x375
ok 173 - multi-question review scroll reaches editing and collection 667x375
  ---
  duration_ms: 1522.791584
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 390x844 smart-blue
ok 174 - multi-question review scroll reaches editing and collection 390x844 smart-blue
  ---
  duration_ms: 1971.625708
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1024x768 smart-blue
ok 175 - multi-question review scroll reaches editing and collection 1024x768 smart-blue
  ---
  duration_ms: 1745.84475
  type: 'test'
  ...
# Subtest: photo wait state: an in-flight upload is not a failure; rejected upload retries the same receipt
ok 176 - photo wait state: an in-flight upload is not a failure; rejected upload retries the same receipt
  ---
  duration_ms: 961.351542
  type: 'test'
  ...
# Subtest: photo wait state: delayed locating already shows the uploaded original, page count and its own progress
ok 177 - photo wait state: delayed locating already shows the uploaded original, page count and its own progress
  ---
  duration_ms: 814.325917
  type: 'test'
  ...
# Subtest: photo wait state: delayed recognition describes the active question as recognizing
ok 178 - photo wait state: delayed recognition describes the active question as recognizing
  ---
  duration_ms: 686.249917
  type: 'test'
  ...
# Subtest: photo wait state: recognition success followed by batch-read failure retries only the canonical read
ok 179 - photo wait state: recognition success followed by batch-read failure retries only the canonical read
  ---
  duration_ms: 663.504041
  type: 'test'
  ...
# Subtest: photo wait state: an open leave dialog unlocks after recognition succeeds but batch synchronization fails
ok 180 - photo wait state: an open leave dialog unlocks after recognition succeeds but batch synchronization fails
  ---
  duration_ms: 736.199917
  type: 'test'
  ...
# Subtest: pointing at a user-edited question preserves recognition provenance
ok 181 - pointing at a user-edited question preserves recognition provenance
  ---
  duration_ms: 1758.894958
  type: 'test'
  ...
# Subtest: final collection verification retries the original unknown receipt
ok 182 - final collection verification retries the original unknown receipt
  ---
  duration_ms: 993.613625
  type: 'test'
  ...
# Subtest: final collection verification reloads a changed version before creating a new receipt
ok 183 - final collection verification reloads a changed version before creating a new receipt
  ---
  duration_ms: 807.155958
  type: 'test'
  ...
# Subtest: 指定教材和单元从原书顺序入口学习，复习独立且首次学习不能跳词
ok 184 - 指定教材和单元从原书顺序入口学习，复习独立且首次学习不能跳词
  ---
  duration_ms: 810.683584
  type: 'test'
  ...
# Subtest: 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · garden
ok 185 - 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · garden
  ---
  duration_ms: 834.858833
  type: 'test'
  ...
# Subtest: 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · smart-blue
ok 186 - 失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · smart-blue
  ---
  duration_ms: 817.362083
  type: 'test'
  ...
# Subtest: 旧混合轮次只能明确继续原轮次，不能因切换到原序另开轮次
ok 187 - 旧混合轮次只能明确继续原轮次，不能因切换到原序另开轮次
  ---
  duration_ms: 558.83425
  type: 'test'
  ...
# Subtest: 正式入口可查看同模式暂停原轮次，显式继续前不恢复或另开轮次
ok 188 - 正式入口可查看同模式暂停原轮次，显式继续前不恢复或另开轮次
  ---
  duration_ms: 878.083625
  type: 'test'
  ...
# Subtest: 刷新保留原序轮次、单元、暂停状态和已保存选择
ok 189 - 刷新保留原序轮次、单元、暂停状态和已保存选择
  ---
  duration_ms: 607.719209
  type: 'test'
  ...
# Subtest: 无效教材单元在重新加载后仍明确报错，不回退到推荐教材或首单元
ok 190 - 无效教材单元在重新加载后仍明确报错，不回退到推荐教材或首单元
  ---
  duration_ms: 702.140666
  type: 'test'
  ...
# Subtest: 待发布教材仍可从独立复习入口学习当前已发布词，针对性请求保留指定单元
ok 191 - 待发布教材仍可从独立复习入口学习当前已发布词，针对性请求保留指定单元
  ---
  duration_ms: 580.817167
  type: 'test'
  ...
# Subtest: 跨单元复习题只改变题面单元，暂停和刷新仍保留轮次范围，恢复冲突不伪写继续
ok 192 - 跨单元复习题只改变题面单元，暂停和刷新仍保留轮次范围，恢复冲突不伪写继续
  ---
  duration_ms: 820.522791
  type: 'test'
  ...
# Subtest: 原序学习完成单元后进入下一待发布单元，不重新打开已完成单元
ok 193 - 原序学习完成单元后进入下一待发布单元，不重新打开已完成单元
  ---
  duration_ms: 773.450541
  type: 'test'
  ...
# Subtest: 教材词条查找控件受控 fixture：teacher 主题双端保留键盘、精确参数、清空和禁用
ok 194 - 教材词条查找控件受控 fixture：teacher 主题双端保留键盘、精确参数、清空和禁用
  ---
  duration_ms: 2659.034375
  type: 'test'
  ...
# Subtest: 教材词条查找控件受控 fixture：admin 主题双端保留键盘、精确参数、清空和禁用
ok 195 - 教材词条查找控件受控 fixture：admin 主题双端保留键盘、精确参数、清空和禁用
  ---
  duration_ms: 2305.386875
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 保存草稿
ok 196 - 整轮内容拒绝衔接受控 fixture：内容400 · 保存草稿
  ---
  duration_ms: 735.558292
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 新词提示
ok 197 - 整轮内容拒绝衔接受控 fixture：内容400 · 新词提示
  ---
  duration_ms: 593.109833
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 语境提示
ok 198 - 整轮内容拒绝衔接受控 fixture：内容400 · 语境提示
  ---
  duration_ms: 647.099208
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 辨义
ok 199 - 整轮内容拒绝衔接受控 fixture：内容400 · 辨义
  ---
  duration_ms: 635.14325
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 暂停
ok 200 - 整轮内容拒绝衔接受控 fixture：内容400 · 暂停
  ---
  duration_ms: 664.866167
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：内容400 · 继续
ok 201 - 整轮内容拒绝衔接受控 fixture：内容400 · 继续
  ---
  duration_ms: 667.813375
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 保存草稿
ok 202 - 整轮内容拒绝衔接受控 fixture：网络异常 · 保存草稿
  ---
  duration_ms: 606.011334
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 新词提示
ok 203 - 整轮内容拒绝衔接受控 fixture：网络异常 · 新词提示
  ---
  duration_ms: 646.638375
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 语境提示
ok 204 - 整轮内容拒绝衔接受控 fixture：网络异常 · 语境提示
  ---
  duration_ms: 650.1905
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 辨义
ok 205 - 整轮内容拒绝衔接受控 fixture：网络异常 · 辨义
  ---
  duration_ms: 706.329167
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 暂停
ok 206 - 整轮内容拒绝衔接受控 fixture：网络异常 · 暂停
  ---
  duration_ms: 741.417166
  type: 'test'
  ...
# Subtest: 整轮内容拒绝衔接受控 fixture：网络异常 · 继续
ok 207 - 整轮内容拒绝衔接受控 fixture：网络异常 · 继续
  ---
  duration_ms: 631.191917
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：重读失败关闭旧卡并保留明确重试
ok 208 - 整轮拒绝并发保护 fixture：重读失败关闭旧卡并保留明确重试
  ---
  duration_ms: 1325.455875
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：首个草稿失效后停止旧卡后续排队写入
ok 209 - 整轮拒绝并发保护 fixture：首个草稿失效后停止旧卡后续排队写入
  ---
  duration_ms: 782.156459
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：旧草稿迟到不改显式恢复的新轮次
ok 210 - 整轮拒绝并发保护 fixture：旧草稿迟到不改显式恢复的新轮次
  ---
  duration_ms: 1898.837833
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：订正卡失效后不保留旧输入离开确认
ok 211 - 整轮拒绝并发保护 fixture：订正卡失效后不保留旧输入离开确认
  ---
  duration_ms: 747.742042
  type: 'test'
  ...
# Subtest: 整轮拒绝并发保护 fixture：确认离开后的旧草稿不能影响重入新页面
ok 212 - 整轮拒绝并发保护 fixture：确认离开后的旧草稿不能影响重入新页面
  ---
  duration_ms: 1574.960416
  type: 'test'
  ...
# Subtest: 页面读取并发保护 fixture：旧单元选择响应不能改写重入新轮次的 URL
ok 213 - 页面读取并发保护 fixture：旧单元选择响应不能改写重入新轮次的 URL
  ---
  duration_ms: 729.12725
  type: 'test'
  ...
# Subtest: 页面读取并发保护 fixture：完成页的旧开轮响应不能覆盖重入的新页面
ok 214 - 页面读取并发保护 fixture：完成页的旧开轮响应不能覆盖重入的新页面
  ---
  duration_ms: 834.093417
  type: 'test'
  ...
# Subtest: 错题教练去除折行改写的旧题，保留提示且可作答
ok 215 - 错题教练去除折行改写的旧题，保留提示且可作答
  ---
  duration_ms: 922.188083
  type: 'test'
  ...
# Subtest: 错题本 single_choice 题卡可操作，草稿与提交结果刷新不丢失
ok 216 - 错题本 single_choice 题卡可操作，草稿与提交结果刷新不丢失
  ---
  duration_ms: 845.696583
  type: 'test'
  ...
# Subtest: 错题本 fill_blank 题卡可操作，草稿与提交结果刷新不丢失
ok 217 - 错题本 fill_blank 题卡可操作，草稿与提交结果刷新不丢失
  ---
  duration_ms: 847.307709
  type: 'test'
  ...
# Subtest: 错题本的带图变式同时显示平行四边形图示和可作答题卡
ok 218 - 错题本的带图变式同时显示平行四边形图示和可作答题卡
  ---
  duration_ms: 578.119
  type: 'test'
  ...
# Subtest: 完整解答题按正文展示，可通过对话作答并刷新恢复
ok 219 - 完整解答题按正文展示，可通过对话作答并刷新恢复
  ---
  duration_ms: 843.621125
  type: 'test'
  ...
# Subtest: 证明步骤分段加粗，桌面与手机均自然换行
ok 220 - 证明步骤分段加粗，桌面与手机均自然换行
  ---
  duration_ms: 595.043917
  type: 'test'
  ...
# Subtest: 损坏的题卡不会泄露协议或阻断继续对话
ok 221 - 损坏的题卡不会泄露协议或阻断继续对话
  ---
  duration_ms: 829.95175
  type: 'test'
  ...
# Subtest: 学习输入框自动增高，粘贴和拖图可预览移除，默认流式且不显示开关
ok 222 - 学习输入框自动增高，粘贴和拖图可预览移除，默认流式且不显示开关
  ---
  duration_ms: 795.751542
  type: 'test'
  ...
# Subtest: 错题学习地图显示保存的标准几何示意图
ok 223 - 错题学习地图显示保存的标准几何示意图
  ---
  duration_ms: 629.2945
  type: 'test'
  ...
# Subtest: 历史纯文字学习地图可补绘标准几何示意图
ok 224 - 历史纯文字学习地图可补绘标准几何示意图
  ---
  duration_ms: 650.387
  type: 'test'
  ...
# Subtest: 代数题不显示不可用的补绘入口
ok 225 - 代数题不显示不可用的补绘入口
  ---
  duration_ms: 602.495792
  type: 'test'
  ...
# Subtest: 只有对话讲解的几何题不显示不可用的补绘入口
ok 226 - 只有对话讲解的几何题不显示不可用的补绘入口
  ---
  duration_ms: 548.552834
  type: 'test'
  ...
# Subtest: 空白地图的几何题不显示不可用的补绘入口
ok 227 - 空白地图的几何题不显示不可用的补绘入口
  ---
  duration_ms: 811.88475
  type: 'test'
  ...
# Subtest: 四步保留右侧下一步，操作区紧凑且桌面手机不溢出
ok 228 - 四步保留右侧下一步，操作区紧凑且桌面手机不溢出
  ---
  duration_ms: 884.481584
  type: 'test'
  ...
# Subtest: 进入费曼主动开场，原讲解与未发送草稿仍可恢复
ok 229 - 进入费曼主动开场，原讲解与未发送草稿仍可恢复
  ---
  duration_ms: 857.488084
  type: 'test'
  ...
# Subtest: 首次进入变式直接出题
ok 230 - 首次进入变式直接出题
  ---
  duration_ms: 682.618834
  type: 'test'
  ...
# Subtest: 首次进入变式直接出题，失败请求历史不能阻断
ok 231 - 首次进入变式直接出题，失败请求历史不能阻断
  ---
  duration_ms: 792.511458
  type: 'test'
  ...
# Subtest: 返回已有变式不重复出题，再练一道沿用换题且保留旧题
ok 232 - 返回已有变式不重复出题，再练一道沿用换题且保留旧题
  ---
  duration_ms: 852.432125
  type: 'test'
  ...
# Subtest: 错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复
ok 233 - 错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复
  ---
  duration_ms: 1295.169083
  type: 'test'
  ...
# Subtest: 错题教练按住空格录音，松开经真实 multipart 上传回填草稿
ok 234 - 错题教练按住空格录音，松开经真实 multipart 上传回填草稿
  ---
  duration_ms: 3740.974958
  type: 'test'
  ...
# Subtest: 错题教练横屏手机触摸录音贴合输入区并回填草稿
ok 235 - 错题教练横屏手机触摸录音贴合输入区并回填草稿
  ---
  duration_ms: 1219.379041
  type: 'test'
  ...
# Subtest: 题卡提交接收前断网保留答案与空输入框，刷新可重试
ok 236 - 题卡提交接收前断网保留答案与空输入框，刷新可重试
  ---
  duration_ms: 872.525458
  type: 'test'
  ...
# Subtest: 题卡提交接收前断网保留答案与原文字草稿，刷新可重试
ok 237 - 题卡提交接收前断网保留答案与原文字草稿，刷新可重试
  ---
  duration_ms: 735.755292
  type: 'test'
  ...
# Subtest: 题卡提交接收后中断保留答案与空输入框，刷新可重试
ok 238 - 题卡提交接收后中断保留答案与空输入框，刷新可重试
  ---
  duration_ms: 809.343
  type: 'test'
  ...
# Subtest: 题卡提交接收后中断保留答案与原文字草稿，刷新可重试
ok 239 - 题卡提交接收后中断保留答案与原文字草稿，刷新可重试
  ---
  duration_ms: 716.872584
  type: 'test'
  ...
# Subtest: 旧版本遗留的内部题卡草稿不会在刷新或切换步骤时泄露
ok 240 - 旧版本遗留的内部题卡草稿不会在刷新或切换步骤时泄露
  ---
  duration_ms: 748.036041
  type: 'test'
  ...
# Subtest: 快捷提示断网时保留原有文字重试方式
ok 241 - 快捷提示断网时保留原有文字重试方式
  ---
  duration_ms: 587.745083
  type: 'test'
  ...
# Subtest: 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
ok 242 - 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
  ---
  duration_ms: 3746.231125
  type: 'test'
  ...
# Subtest: 拍题显式语音入口从按钮录音追加草稿，短按不录音且仅手动发送
ok 243 - 拍题显式语音入口从按钮录音追加草稿，短按不录音且仅手动发送
  ---
  duration_ms: 1650.215333
  type: 'test'
  ...
# Subtest: 拍题显式语音按钮在双主题手机、电脑和横屏常驻，按住后回填
ok 244 - 拍题显式语音按钮在双主题手机、电脑和横屏常驻，按住后回填
  ---
  duration_ms: 6943.812333
  type: 'test'
  ...
# Subtest: 拍题语音按钮转写禁用失焦不会取消已完成录音
ok 245 - 拍题语音按钮转写禁用失焦不会取消已完成录音
  ---
  duration_ms: 1427.652375
  type: 'test'
  ...
# Subtest: 拍题显式语音按钮取消、切阶段和离页均不上传旧录音
ok 246 - 拍题显式语音按钮取消、切阶段和离页均不上传旧录音
  ---
  duration_ms: 2222.400917
  type: 'test'
  ...
# Subtest: 拍题显式语音入口在加载、不可用、忙和历史状态仍可见且禁用
ok 247 - 拍题显式语音入口在加载、不可用、忙和历史状态仍可见且禁用
  ---
  duration_ms: 3122.859041
  type: 'test'
  ...
# Subtest: 拍题四步长按回填，录音中切换阶段取消并保留原阶段草稿
ok 248 - 拍题四步长按回填，录音中切换阶段取消并保留原阶段草稿
  ---
  duration_ms: 1543.092708
  type: 'test'
  ...
# Subtest: 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
ok 249 - 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
  ---
  duration_ms: 1052.125541
  type: 'test'
  ...
# Subtest: 拍题学习补齐原记录英文朗读与粘贴拖入图片，双端保持主操作可见
ok 250 - 拍题学习补齐原记录英文朗读与粘贴拖入图片，双端保持主操作可见
  ---
  duration_ms: 768.64475
  type: 'test'
  ...
# Subtest: 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
ok 251 - 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
  ---
  duration_ms: 706.450667
  type: 'test'
  ...
# Subtest: 学习地图 done 无需 EOF 即结束等待，刷新只读已保存结果
ok 252 - 学习地图 done 无需 EOF 即结束等待，刷新只读已保存结果
  ---
  duration_ms: 1519.646458
  type: 'test'
  ...
# Subtest: 版本冲突保留草稿，手动重试复用命令身份且不重复写入
ok 253 - 版本冲突保留草稿，手动重试复用命令身份且不重复写入
  ---
  duration_ms: 745.79425
  type: 'test'
  ...
# Subtest: 错题聊天将受控 geometry 回复渲染为图示
ok 254 - 错题聊天将受控 geometry 回复渲染为图示
  ---
  duration_ms: 650.114875
  type: 'test'
  ...
# Subtest: 聊天停止释放连接，重试复用身份，切换步骤保留服务端记录
ok 255 - 聊天停止释放连接，重试复用身份，切换步骤保留服务端记录
  ---
  duration_ms: 1579.420167
  type: 'test'
  ...
# Subtest: 超时中止连接并保留 pending，退出页面同样释放流
ok 256 - 超时中止连接并保留 pending，退出页面同样释放流
  ---
  duration_ms: 1664.8405
  type: 'test'
  ...
# Subtest: 题卡两端显示真实知识点，手机两列桌面自适应，点题仍看原详情
ok 257 - 题卡两端显示真实知识点，手机两列桌面自适应，点题仍看原详情
  ---
  duration_ms: 1552.233334
  type: 'test'
  ...
# Subtest: 一个下拉框选择与搜索错题本，搜索不改变题目范围，底部新建，两端无溢出
ok 258 - 一个下拉框选择与搜索错题本，搜索不改变题目范围，底部新建，两端无溢出
  ---
  duration_ms: 3201.217167
  type: 'test'
  ...
# Subtest: 手机新建本保留失败输入，刷新后按本查看，点题先详情再学习
ok 259 - 手机新建本保留失败输入，刷新后按本查看，点题先详情再学习
  ---
  duration_ms: 2964.954834
  type: 'test'
  ...
# Subtest: 错题本学习地图和教练英文一键朗读，中文/未完成回复无按钮，切阶段停止
ok 260 - 错题本学习地图和教练英文一键朗读，中文/未完成回复无按钮，切阶段停止
  ---
  duration_ms: 1137.999666
  type: 'test'
  ...
1..260
# tests 260
# suites 0
# pass 260
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 316127.296709
````
<!-- END RAW artifacts/core-learning/browser.log -->

</details>
