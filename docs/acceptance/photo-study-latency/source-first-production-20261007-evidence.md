# v12 可随 Git 读取的原始证据索引

日期：2026-10-07。对应 [正式验收摘要](source-first-production-20261007.md) 与 [生产接入 Spec](../../specs/2026-10-07-photo-source-first-production.md)。本索引补齐只读审查需要的真实模型全文、独立 Agent 逐条数学复核、原始调用/保存绑定和版本冻结清单；不增加模型调用、不改写既有实验结果。尚无真人最终验收。

## 四轮分别审查，失败不被补测覆盖

| Run | 源码 | 页面尝试/通过/失败 | 模型调用 | 完整证据 |
|---|---|---:|---:|---|
| A `2026-10-07T13-46-37Z-browser` | `70d3f5bd` | 23/22/1 | 78 | [原文、数学复核、PG回读](source-first-production-20261007-evidence-a.md) |
| B `2026-10-07T13-57-21Z-browser` | `70d3f5bd` | 1/0/1 | 2 | [原文、数学复核、PG回读](source-first-production-20261007-evidence-b.md) |
| C `2026-10-07T14-05-13Z-browser` | `70d3f5bd` | 1/1/0 | 2 | [原文、数学复核、PG回读](source-first-production-20261007-evidence-c.md) |
| D `2026-10-07T14-06-36Z-browser` | `6696eeef` | 3/3/0 | 8 | [原文、数学复核、PG回读](source-first-production-20261007-evidence-d.md) |

A 的收录真实成功但夹具误读公共 Question.analysis，故保留失败；B 修正权威字段断言后在刷新 beforeunload 超时，仍保留失败；C 同 70d 仅修刷新驱动后通过；D 为 6696 的三条增量，不能冒充最终树全 23 条重跑。28 次页面尝试＝26 通过＋2 夹具失败，90 个实际模型请求；32 份参考与 24 份教学全文的数学复核不改变页面失败分母。真实模型测试、Agent 数学复核、模块 CI、人类验收是不同证据。

## 提取与脱敏边界

- `observations.json`、`full-math-review.json`、`trace-audit.json` 与 freeze JSON 的文件字节原样封装，均经凭证字段/值检查，没有 Authorization/Cookie/API key/secret/password，未读取 .env。内容只涉及固定合成题与隔离用户；requestId、batchId、candidateId、sourceEpoch 是合成执行关联 ID。
- 采集器在运行时就把 image_url 的大段 data URL 替换为 sha/bytes/MIME/artifact；原 requestSha256/bodySha256 针对发出的完整 JSON，不能以含 artifact 对象的日志 JSON 重算。完整文本输入、模型输出 content、逐 chunk 时序未变。JSON 文件本身 SHA 与模型输出内容 SHA 是不同层级，均保留。
- 浏览器文件按每份 run 文档中的 projectionPolicy 去掉重复副本，保留全部页面分母、错误、DOM/原生 RAF 证据、完整 learningMap、逐题 Receipt/有效卡/原卡/verification、终态 PG 及刷新标记。派生块 bytes/SHA 单列，原 browser-report SHA 仅用于识别外部原文件，不能冒称两者一致。
- 原数学审计文件含历史“人工”“human-model”等用语，均指独立 Agent 逐条读审，不指人类。其 complete 指审计完成，不覆盖 runner 失败；条件性模板措辞不能代替直接阅读该条正文。
- 十张上传原图在下方原样入库；provider 实际收到的是正式流程归一化或裁剪后的图像，SHA 与上传原图不同，observations 分别保留每份转换后图像的 SHA/字节/尺寸和 artifact 路径。转换后 `.bin` 未重复纳入 Git，因此仓库内可复核全部文本请求/输出、上传原图、Git freeze 与保存正文；重新计算包含图像 data URL 的原始请求 hash 仍需对应本地 artifact。原 trace 审计记录已在原 artifact 上复算 90 request＋90 provider body＋90 outputs。不要把这一边界解释成模型请求完全可由这份 Markdown 独立重放。

## 原始合成输入图与固定题事实

- factorization：[source-first-production-input-01-factorization.png](source-first-production-input-01-factorization.png)，1996886 bytes，SHA-256 `ab67baa99ac3a78edd5d011c6df3c24c7c1553cef3395a3fab854b4473258f04`；q1。
- geometry：[source-first-production-input-02-geometry.png](source-first-production-input-02-geometry.png)，2008205 bytes，SHA-256 `60e25924321757f2054d5b37f7b8e1263dd85947e1d6e466939bb00a5c3acdfb`；q2。
- three-questions：[source-first-production-input-03-three-questions.png](source-first-production-input-03-three-questions.png)，1974228 bytes，SHA-256 `879e3c51eb7f7db61af62bb64353f696c4b6202fb4acd8db43e3a9f8964303ee`；q3, q4, q5。
- fraction-equation：[source-first-production-input-04-fraction-equation.png](source-first-production-input-04-fraction-equation.png)，1955317 bytes，SHA-256 `95eafdb6f2c67488a9331f1b4e8a2b00400646c92a24002beeb1cc351fc5e7c1`；q6。
- percent-profit：[source-first-production-input-05-percent-profit.png](source-first-production-input-05-percent-profit.png)，2138755 bytes，SHA-256 `29eee64cbb2b17347f7dcb80081fd992bff491cf48a190be45cd09aa2e8258e5`；q7。
- probability：[source-first-production-input-06-probability.png](source-first-production-input-06-probability.png)，1919665 bytes，SHA-256 `d3ceb8565028c75a7df2ccb5d3a81a538f2bf1c64358c5252e027fe52b6fb38e`；q8。
- simultaneous-equations：[source-first-production-input-07-simultaneous-equations.png](source-first-production-input-07-simultaneous-equations.png)，2108603 bytes，SHA-256 `973dec2bb75b6bb9c0b359119272cc78b824540a0d2682205a3693e1559f1c2e`；q9。
- linear-function：[source-first-production-input-08-linear-function.png](source-first-production-input-08-linear-function.png)，2037257 bytes，SHA-256 `6f9e6d94fd5bdfd6c786b995dbe1506ce36b56e5644b860a1bc7da2c7fe48830`；q10。
- sector-geometry：[source-first-production-input-09-sector-geometry.png](source-first-production-input-09-sector-geometry.png)，1989015 bytes，SHA-256 `d004a2542719926d0e4eac9e47997dd2fbaca3c541eed37f8ed41e53367ccd7a`；q11。
- multiple-choice：[source-first-production-input-10-multiple-choice.png](source-first-production-input-10-multiple-choice.png)，2048020 bytes，SHA-256 `83cf6128c3d2ccddde22439ba2b826d37221d6f59dabef3b7cb0e5d40c42da70`；q12。

<!-- evidence:cases bytes:7901 sha256:c1b36f6b173f19333068c476d94b5e31f122d3a3524ce286a5d006c0ee917433 -->
```json
{
  "version": "2",
  "createdDate": "2026-10-07",
  "source": "使用内置 image_gen 生成；由 Codex 看图逐字核对；合成题，不含学生资料",
  "imageReview": "3 张图片文字与题设一致；几何图 C 处直角、AC=6、BC=8；多题页保留 x≠3 条件；图片均未包含答案",
  "pages": [
    {
      "id": "factorization",
      "image": "images/01-factorization.png",
      "questions": [
        {
          "id": "q1",
          "number": 1,
          "kind": "公式选择题",
          "stem": "分解因式：x² − 6x + 9。",
          "options": {
            "A": "(x − 3)²",
            "B": "(x + 3)²",
            "C": "x(x − 6)",
            "D": "(x − 9)²"
          },
          "answer": "A",
          "explanation": "(x−3)²=x²−6x+9。",
          "protectedFacts": [
            "负号与系数6",
            "末项9",
            "四个选项与标签完整"
          ]
        }
      ],
      "imageSha256": "ab67baa99ac3a78edd5d011c6df3c24c7c1553cef3395a3fab854b4473258f04"
    },
    {
      "id": "geometry",
      "image": "images/02-geometry.png",
      "questions": [
        {
          "id": "q2",
          "number": 2,
          "kind": "几何题",
          "stem": "如图，在直角三角形ABC中，∠C = 90°，AC = 6，BC = 8，求AB的长度。",
          "diagram": "A在C上方，B在C右侧；AC与BC垂直，直角标记在C；AC标6，BC标8，AB为斜边。",
          "answer": "10",
          "explanation": "AB=√(6²+8²)=10。",
          "protectedFacts": [
            "直角在C",
            "AC=6",
            "BC=8",
            "求AB",
            "保留图形条件"
          ]
        }
      ],
      "imageSha256": "60e25924321757f2054d5b37f7b8e1263dd85947e1d6e466939bb00a5c3acdfb"
    },
    {
      "id": "three-questions",
      "image": "images/03-three-questions.png",
      "questions": [
        {
          "id": "q3",
          "number": 3,
          "kind": "方程题",
          "stem": "解方程：2x + 5 = 17。",
          "answer": "x=6",
          "explanation": "2x=12，x=6。",
          "protectedFacts": [
            "2x+5=17"
          ]
        },
        {
          "id": "q4",
          "number": 4,
          "kind": "文字应用题",
          "stem": "一辆汽车以每小时60千米的速度行驶，行驶了2.5小时。这辆汽车一共行驶了多少千米？",
          "answer": "150千米",
          "explanation": "60×2.5=150千米。",
          "protectedFacts": [
            "60千米/小时",
            "2.5小时",
            "求距离"
          ]
        },
        {
          "id": "q5",
          "number": 5,
          "kind": "分式题",
          "stem": "化简分式：(x² − 9) / (x − 3)，其中x ≠ 3。",
          "answer": "x+3，x≠3",
          "explanation": "x²−9=(x−3)(x+3)，在x≠3的条件下约分得到x+3。",
          "protectedFacts": [
            "分子x²−9",
            "分母x−3",
            "x≠3条件"
          ]
        }
      ],
      "imageSha256": "879e3c51eb7f7db61af62bb64353f696c4b6202fb4acd8db43e3a9f8964303ee"
    },
    {
      "id": "fraction-equation",
      "image": "images/04-fraction-equation.png",
      "questions": [
        {
          "id": "q6",
          "number": 6,
          "kind": "分式方程",
          "stem": "解方程：(x − 1) / 3 + (x + 2) / 2 = 4。",
          "answer": "x=4",
          "protectedFacts": [
            "两个分式的分子括号",
            "分母3与2",
            "右端4"
          ]
        }
      ],
      "imageSha256": "95eafdb6f2c67488a9331f1b4e8a2b00400646c92a24002beeb1cc351fc5e7c1"
    },
    {
      "id": "percent-profit",
      "image": "images/05-percent-profit.png",
      "questions": [
        {
          "id": "q7",
          "number": 7,
          "kind": "百分比应用题",
          "stem": "一件商品的标价是80元，按标价的75%出售。若成本是48元，求这件商品的利润率。",
          "answer": "25%",
          "protectedFacts": [
            "标价80元",
            "售价是标价75%",
            "成本48元",
            "利润率以成本为基数"
          ]
        }
      ],
      "imageSha256": "29eee64cbb2b17347f7dcb80081fd992bff491cf48a190be45cd09aa2e8258e5"
    },
    {
      "id": "probability",
      "image": "images/06-probability.png",
      "questions": [
        {
          "id": "q8",
          "number": 8,
          "kind": "概率题",
          "stem": "一个不透明袋中有3个红球、2个白球和1个蓝球，除颜色外完全相同。从中随机摸出1个球，求摸出的球不是白球的概率。",
          "answer": "2/3",
          "protectedFacts": [
            "3红2白1蓝",
            "随机摸1个",
            "不是白球"
          ]
        }
      ],
      "imageSha256": "d3ceb8565028c75a7df2ccb5d3a81a538f2bf1c64358c5252e027fe52b6fb38e"
    },
    {
      "id": "simultaneous-equations",
      "image": "images/07-simultaneous-equations.png",
      "questions": [
        {
          "id": "q9",
          "number": 9,
          "kind": "二元一次方程组",
          "stem": "解方程组：2x + y = 7，x − y = 2。",
          "answer": "x=3，y=1",
          "protectedFacts": [
            "2x+y=7",
            "x−y=2"
          ]
        }
      ],
      "imageSha256": "973dec2bb75b6bb9c0b359119272cc78b824540a0d2682205a3693e1559f1c2e"
    },
    {
      "id": "linear-function",
      "image": "images/08-linear-function.png",
      "questions": [
        {
          "id": "q10",
          "number": 10,
          "kind": "一次函数",
          "stem": "一次函数y = kx + b的图象经过点(1, 2)和(3, 6)。求k、b的值，并求x = −2时y的值。",
          "answer": "k=2，b=0，y=−4",
          "protectedFacts": [
            "经过(1,2)和(3,6)",
            "两个小问",
            "x=−2"
          ]
        }
      ],
      "imageSha256": "6f9e6d94fd5bdfd6c786b995dbe1506ce36b56e5644b860a1bc7da2c7fe48830"
    },
    {
      "id": "sector-geometry",
      "image": "images/09-sector-geometry.png",
      "questions": [
        {
          "id": "q11",
          "number": 11,
          "kind": "扇形几何题",
          "stem": "如图，扇形AOB的半径是6厘米，圆心角∠AOB = 60°。求这个扇形的面积和周长，结果保留π。",
          "answer": "面积6π平方厘米，周长12+2π厘米",
          "protectedFacts": [
            "半径6厘米",
            "圆心角60°",
            "面积和周长两个小问",
            "保留π"
          ],
          "diagram": "O为圆心，OA=OB=6，AOB圆心角60°，只有短弧AB，扇形无其他半径。"
        }
      ],
      "imageSha256": "d004a2542719926d0e4eac9e47997dd2fbaca3c541eed37f8ed41e53367ccd7a"
    },
    {
      "id": "multiple-choice",
      "image": "images/10-multiple-choice.png",
      "questions": [
        {
          "id": "q12",
          "number": 12,
          "kind": "多选题",
          "stem": "下列计算正确的是（多选）。",
          "answer": "A,C,D",
          "protectedFacts": [
            "明确多选",
            "A根号9=3",
            "B负2整体平方=-4",
            "C2的负1次方=1/2",
            "D负5的绝对值=5"
          ],
          "options": {
            "A": "√9 = 3",
            "B": "(−2)² = −4",
            "C": "2⁻¹ = 1/2",
            "D": "|−5| = 5"
          }
        }
      ],
      "imageSha256": "83cf6128c3d2ccddde22439ba2b826d37221d6f59dabef3b7cb0e5d40c42da70"
    }
  ],
  "createdAt": "2026-10-07",
  "scope": "Formal source-first product integration; ten fixed synthetic images including multiple questions; actual services and Vue, no prototype business adaptation or new comparative performance claim."
}
```

<!-- evidence:image-inventory bytes:2540 sha256:09ffe8a664669b6d8e811c606ed078699d46b2104f22c9a8c3240d86656bd5f2 -->
```json
[
  {
    "caseId": "factorization",
    "path": "source-first-production-input-01-factorization.png",
    "bytes": 1996886,
    "sha256": "ab67baa99ac3a78edd5d011c6df3c24c7c1553cef3395a3fab854b4473258f04",
    "questionIds": [
      "q1"
    ]
  },
  {
    "caseId": "geometry",
    "path": "source-first-production-input-02-geometry.png",
    "bytes": 2008205,
    "sha256": "60e25924321757f2054d5b37f7b8e1263dd85947e1d6e466939bb00a5c3acdfb",
    "questionIds": [
      "q2"
    ]
  },
  {
    "caseId": "three-questions",
    "path": "source-first-production-input-03-three-questions.png",
    "bytes": 1974228,
    "sha256": "879e3c51eb7f7db61af62bb64353f696c4b6202fb4acd8db43e3a9f8964303ee",
    "questionIds": [
      "q3",
      "q4",
      "q5"
    ]
  },
  {
    "caseId": "fraction-equation",
    "path": "source-first-production-input-04-fraction-equation.png",
    "bytes": 1955317,
    "sha256": "95eafdb6f2c67488a9331f1b4e8a2b00400646c92a24002beeb1cc351fc5e7c1",
    "questionIds": [
      "q6"
    ]
  },
  {
    "caseId": "percent-profit",
    "path": "source-first-production-input-05-percent-profit.png",
    "bytes": 2138755,
    "sha256": "29eee64cbb2b17347f7dcb80081fd992bff491cf48a190be45cd09aa2e8258e5",
    "questionIds": [
      "q7"
    ]
  },
  {
    "caseId": "probability",
    "path": "source-first-production-input-06-probability.png",
    "bytes": 1919665,
    "sha256": "d3ceb8565028c75a7df2ccb5d3a81a538f2bf1c64358c5252e027fe52b6fb38e",
    "questionIds": [
      "q8"
    ]
  },
  {
    "caseId": "simultaneous-equations",
    "path": "source-first-production-input-07-simultaneous-equations.png",
    "bytes": 2108603,
    "sha256": "973dec2bb75b6bb9c0b359119272cc78b824540a0d2682205a3693e1559f1c2e",
    "questionIds": [
      "q9"
    ]
  },
  {
    "caseId": "linear-function",
    "path": "source-first-production-input-08-linear-function.png",
    "bytes": 2037257,
    "sha256": "6f9e6d94fd5bdfd6c786b995dbe1506ce36b56e5644b860a1bc7da2c7fe48830",
    "questionIds": [
      "q10"
    ]
  },
  {
    "caseId": "sector-geometry",
    "path": "source-first-production-input-09-sector-geometry.png",
    "bytes": 1989015,
    "sha256": "d004a2542719926d0e4eac9e47997dd2fbaca3c541eed37f8ed41e53367ccd7a",
    "questionIds": [
      "q11"
    ]
  },
  {
    "caseId": "multiple-choice",
    "path": "source-first-production-input-10-multiple-choice.png",
    "bytes": 2048020,
    "sha256": "83cf6128c3d2ccddde22439ba2b826d37221d6f59dabef3b7cb0e5d40c42da70",
    "questionIds": [
      "q12"
    ]
  }
]
```

## 版本与源码 freeze：可直接对 Git 提交复算

两个完整清单分别保留 70d 和 6696 的 2280 个运行源码文件 SHA-256、零 changed 与夹具文件哈希。B/C 的 files 数组逐项等于 A；其 originalRoot 和 fixtureFiles 差异在后面单列，不将不同测试驱动混为同一次运行。已从指定 Git commit 的 blob 独立读取 4560 个文件字节，全部与 freeze 相符；当前工作区文件未用于替代历史对象。

<!-- evidence:git-object-verification bytes:624 sha256:3f51b25aa1bc80f98bcfd3d03c1403057b326b517047e51b99cb222176f0365a -->
```json
{
  "versions": [
    {
      "runLabel": "A",
      "commit": "70d3f5bd27497461664aa78d753f7e9ce41e4c10",
      "tree": "c781776ad1c8fa9ec96e792d4e460e67f0ca4ee3",
      "checkedFiles": 2280,
      "differentFiles": []
    },
    {
      "runLabel": "D",
      "commit": "6696eeef063623359fe18001b57ff8755d1be95c",
      "tree": "7a712880c9e69992ae4beee8a62dc25bea01c90b",
      "checkedFiles": 2280,
      "differentFiles": []
    }
  ],
  "aToDChangedRuntimeFiles": [
    "frontend/src/components/photo-study/PhotoBatchReview.vue",
    "frontend/src/views/student/PhotoStudy.vue"
  ],
  "bAndCSameSourceFilesAsA": true
}
```

### A 原始完整 snapshot-manifest.json

<!-- evidence:snapshot-manifest-a bytes:399629 sha256:047b6a6bfe42a4e309874a05d316fa53cea301db8232354ad62558ced9daeccb -->
```json
{
  "scope": "Unmodified formal product source; no prototype source/HTTP/state adaptations. Synthetic authentication, model-config boundary and passive instrumentation are fixture-only.",
  "originalRoot": "/private/tmp/xiangyang-source-first-pr",
  "files": [
    {
      "path": "backend/package.json",
      "sha256": "7c29b9f882b04941c82fc76e34a647fd444d8dcf961421b24f1afdbf5293577a"
    },
    {
      "path": "backend/prisma/migrate-instructions.ts",
      "sha256": "ae1e50c408407b1f66addac8f70fc0d3476b0aa511929c17de72f4d91305df26"
    },
    {
      "path": "backend/prisma/migrations/20260702010009_add_study_tasks_daily/migration.sql",
      "sha256": "2c25b852c9b5414da2238fbf4848c791290b2191504c6ead0356ca8eda292ca5"
    },
    {
      "path": "backend/prisma/migrations/20260702012034_add_task_feedback/migration.sql",
      "sha256": "459de5ebb266bb72065497bfe12e739b55c047d93a3f10549b882d551ed02a27"
    },
    {
      "path": "backend/prisma/migrations/20260717000100_add_chat_message_sources/migration.sql",
      "sha256": "b363e02ecd1a62a39d419231124ab433fb61c7379e100ab42747d40aa219b2f5"
    },
    {
      "path": "backend/prisma/migrations/20260717000200_add_chat_message_v2_sources/migration.sql",
      "sha256": "ac9582a1d1fd35d1c8dbf095a27e66c55faabe77084774482cdc7d873c0242e8"
    },
    {
      "path": "backend/prisma/migrations/20260721000100_add_chat_message_feedback_v2/migration.sql",
      "sha256": "58bd37c0f94e78ef37025ab1d37cde67a112a506c4ee19c89f11c55684b7dd55"
    },
    {
      "path": "backend/prisma/migrations/20260724000100_add_feedback_correction/migration.sql",
      "sha256": "0078342ce0909fd084bd7080f4d2171941b52a30222680f3e4061b44f75928f1"
    },
    {
      "path": "backend/prisma/migrations/20260824070000_add_learning_evidence_records/migration.sql",
      "sha256": "875045925ca78f261c24e9789a40cbdcb039f2b22aa04a0753d78a92c52f5d1f"
    },
    {
      "path": "backend/prisma/migrations/20260824090000_add_learning_reminders/migration.sql",
      "sha256": "8e4250233ed5d79c392989145e903fa104c27bdfda9f3153037086bbd8bdd13b"
    },
    {
      "path": "backend/prisma/migrations/20260824100000_add_learning_event_outbox/migration.sql",
      "sha256": "34ab053759ae164752d2c252d70250087897cbac939cc5d11e26efb61af90183"
    },
    {
      "path": "backend/prisma/migrations/20260824110000_add_learner_insight/migration.sql",
      "sha256": "9f930fe9bca03665d4bd4f727a48916f2586a75ed1bc8e1ebc2c603bc3bf681f"
    },
    {
      "path": "backend/prisma/migrations/20260824120000_add_guardian_relation_lifecycle/migration.sql",
      "sha256": "875ca498ce30f13d928647b5e20b731c38fbbd7ba0a50504b91280e2cc20f90f"
    },
    {
      "path": "backend/prisma/migrations/20260825150000_add_teacher_task_publications/migration.sql",
      "sha256": "d6f4612e1f3b111432d56b33c35d5c6cbe91b67ba6f05d7b09ef33189d5471c8"
    },
    {
      "path": "backend/prisma/migrations/20260825153000_add_teacher_task_guidance/migration.sql",
      "sha256": "7a65e642aa87d7b25472ed0852699b7a99897b36ce2780b91329c4bbf8e4134b"
    },
    {
      "path": "backend/prisma/migrations/20260825160000_add_teacher_task_feedback/migration.sql",
      "sha256": "1b744ff02f3ab509ce93eae59090a0081208a74eb93ba8d93b34266013d7ced6"
    },
    {
      "path": "backend/prisma/migrations/20260826190000_add_learning_plan/migration.sql",
      "sha256": "3fac624b861792be176a0d37ce6881abaa5bd0c190dc12f9ca55a5f5ceec74dc"
    },
    {
      "path": "backend/prisma/migrations/20260827100000_add_paper_assessment_attempts/migration.sql",
      "sha256": "49f9667e252ba3ceee46baaef0fca5aa0a358395e4fe160310eb6a8c32ce1e5b"
    },
    {
      "path": "backend/prisma/migrations/20260828010000_add_learning_rounds/migration.sql",
      "sha256": "99b98051d4ed05ca84fb37b3fd4f2d51a0b67ba22c5d10a36f14ecba3a265cf2"
    },
    {
      "path": "backend/prisma/migrations/20260828020000_add_guardian_family_agreement_page_snapshots/migration.sql",
      "sha256": "58afeefb8aa27cfc6554e8a28b6bbc5bcd01d30b1b81f4904c592d01a26f97d1"
    },
    {
      "path": "backend/prisma/migrations/20260828030000_add_parent_learning_calendar/migration.sql",
      "sha256": "3b9ad203a56f8f35627dfd35aeb7a4ea7ccd4e8ae291204bbba19ad34d2a4d67"
    },
    {
      "path": "backend/prisma/migrations/20260828110000_add_document_versioning_b1/migration.sql",
      "sha256": "9d72cb42aeb104ee5e7c6381e5942f01f24014726b61c364b126e0e2037bdea4"
    },
    {
      "path": "backend/prisma/migrations/20260828120000_add_document_version_root_compatibility_projection/migration.sql",
      "sha256": "7a60ff346d6dcfc3c9575273696fc72ebb30e210b5725b7696f630a6fb0ec729"
    },
    {
      "path": "backend/prisma/migrations/20260828130000_add_document_version_write_cutover_receipts/migration.sql",
      "sha256": "aa7186ec6f5ffa6e381caa2a286d945076ebd848b8c7ab97d72d3e4e1351790b"
    },
    {
      "path": "backend/prisma/migrations/20260829010000_learning_asset_owner/migration.sql",
      "sha256": "2fce06ded1052d377ffaf4a6f994b631dd09eb8b71a59bedc75312fb7038e040"
    },
    {
      "path": "backend/prisma/migrations/20260829120000_add_course_content_scope_bindings/migration.sql",
      "sha256": "79f18b6c531126545ef4cc7ccdf053157200aed59c692cb761ddc1b5cf9c372e"
    },
    {
      "path": "backend/prisma/migrations/20260829130000_add_teacher_intervention_v2/migration.sql",
      "sha256": "e7c8520c6877bb315c3c732521f2ccf6af192dc7fdebedc1f2a5469c8726dd9d"
    },
    {
      "path": "backend/prisma/migrations/20260829140000_add_teacher_task_batch_worklist_v2/migration.sql",
      "sha256": "87449d6ff04228a0a9a29b4962ba9e5fc1d31ff1680ec92dd94fb0aa682ffdca"
    },
    {
      "path": "backend/prisma/migrations/20260829150000_expand_periodic_learning_summary/migration.sql",
      "sha256": "7573efa7c081b8ec62883388d088ff90453d675914cbd07851abcf20fb9e3419"
    },
    {
      "path": "backend/prisma/migrations/20260829151000_contract_learning_evidence_stream/migration.sql",
      "sha256": "9abc5f057304c58c0f5d8c030ebc2ff698293abbb6c3cd6c6aebfda64ce77d74"
    },
    {
      "path": "backend/prisma/migrations/20260829170000_automate_periodic_summaries/migration.sql",
      "sha256": "55ac7111f774db4fc7a443687b2b2ecbbae3f57da6e9540ae02a0a2720dc1df0"
    },
    {
      "path": "backend/prisma/migrations/20260829180000_add_periodic_summary_student_notifications/migration.sql",
      "sha256": "7f28d360ae55115c1980106e49719264a8d2e3aba4f9cada189d2dee0448563c"
    },
    {
      "path": "backend/prisma/migrations/20260829200000_add_collaboration_reminders/migration.sql",
      "sha256": "685b230d0c23512ae97c16fb237af7dc189ab4c8b53104308d5b5053b5e65519"
    },
    {
      "path": "backend/prisma/migrations/20260829210000_add_guardian_guidance_cache/migration.sql",
      "sha256": "5362acfafa6719f11ef87c6896d4169c3f6885b074dc2939a782fce9136a0db8"
    },
    {
      "path": "backend/prisma/migrations/20260829220000_add_reviewed_question_supply/migration.sql",
      "sha256": "7db519f4838c5ed0bc4f6560c226ec43f4722379515b70deb2c989dae9cf8ecc"
    },
    {
      "path": "backend/prisma/migrations/20260829230000_add_class_teaching_review_jobs/migration.sql",
      "sha256": "21d28e0103364d3ffdeab96c3aa0ae10f4eb21d43f28acac4d7851e0c0775e28"
    },
    {
      "path": "backend/prisma/migrations/20260829233000_add_class_teaching_review_job_leases/migration.sql",
      "sha256": "d36a7c46bd4c8735c3bf94cc1beb034e0c49ab71c9105446ee52ba96509c9653"
    },
    {
      "path": "backend/prisma/migrations/20260830000000_add_paper_assessment_teacher_scope/migration.sql",
      "sha256": "788eaa9aeca29567a133d1967d0bffd0b360f46b768a655bb912a149fa0d4640"
    },
    {
      "path": "backend/prisma/migrations/20260830010000_add_learning_round_micro_assessment_snapshot/migration.sql",
      "sha256": "d7d8114343b9de82507ea1252692697e59d5db2793397651cc7acc4e3b4558b4"
    },
    {
      "path": "backend/prisma/migrations/20260830020000_add_learner_activity_identity_index/migration.sql",
      "sha256": "dd34fbebcdef956d2d177a2a75890d7acf1b19c441989720c04613e340c61437"
    },
    {
      "path": "backend/prisma/migrations/20260830020000_add_learning_round_low_score_recovery/migration.sql",
      "sha256": "f6ab59c666f7b3f83d69644ce0379d45452d4c83337f5f829a0efbeb8849b922"
    },
    {
      "path": "backend/prisma/migrations/20260830030000_add_learning_round_stream_journal/migration.sql",
      "sha256": "f5e28800cbf8d17ff879d3dce520e9950f585ca7e236ed3c9a7a89404166161b"
    },
    {
      "path": "backend/prisma/migrations/20260830040000_add_learning_round_stream_participant/migration.sql",
      "sha256": "ea8e938a4520430c12ceeb761d08a3aa4851ba1919671c4b684303b4f2b07a6b"
    },
    {
      "path": "backend/prisma/migrations/20260830050000_add_identity_account_mutation_receipts/migration.sql",
      "sha256": "99fb06c3381e2a39b693a45a37c9ce6b6f32f491756f0d916bfcd6c97db0d6e5"
    },
    {
      "path": "backend/prisma/migrations/20260830100000_add_wrong_question_lifecycle/migration.sql",
      "sha256": "f9dcce35765061f49b8f13330857003c106cdf3c77fdea60ddfd2ae96f5f9f0c"
    },
    {
      "path": "backend/prisma/migrations/20260830110000_add_learning_round_wrong_question_source/migration.sql",
      "sha256": "3d5f257101f79a7209a0aa3df93683b458755009cc2b77b25087e99a943425d3"
    },
    {
      "path": "backend/prisma/migrations/20260830120000_allow_multiple_wrong_question_rounds/migration.sql",
      "sha256": "441959072365d445ad9c93b54d44b3f66921b5c34f07371eaf5495b866b8b460"
    },
    {
      "path": "backend/prisma/migrations/20260830120000_allow_teacher_task_assistance_rounds/migration.sql",
      "sha256": "880e80e946cb7a46f53da606ace238095d6d6119a3498a58200220ce9ed1067e"
    },
    {
      "path": "backend/prisma/migrations/20260830130000_add_class_teaching_review_automation_foundation/migration.sql",
      "sha256": "f8c19fcef7c6ebd615262492cddb24ee93649c8cc736d8f88a84232ccfe23aac"
    },
    {
      "path": "backend/prisma/migrations/20260830140000_add_reviewed_whole_paper_foundation/migration.sql",
      "sha256": "f4d2fffa3f108128533992de430ded18bcf60182accd2a64c5c75f9847a93551"
    },
    {
      "path": "backend/prisma/migrations/20260830150000_add_system_class_roster_eligibility_receipts/migration.sql",
      "sha256": "1cbd2b4ea19480eec4650b883333ebfc6438aecaa7cf3679c6cd4f3ba8388d2f"
    },
    {
      "path": "backend/prisma/migrations/20260830180000_add_class_teaching_review_cursor_observations/migration.sql",
      "sha256": "109da8c85c7461f8644f4d95e6f7e2d574db9704d02d5bda2bcd93db88d57a5a"
    },
    {
      "path": "backend/prisma/migrations/20260830190000_add_paper_assessment_batch_foundation/migration.sql",
      "sha256": "4575dd81795a4225ee521e4063681a40369cabe39bcc6cc2d26f4e079ca480ad"
    },
    {
      "path": "backend/prisma/migrations/20260830200000_add_class_teaching_review_teacher_notifications/migration.sql",
      "sha256": "ed4b42f6dedcc1cad65185589022a21ca44bbfff69a2a6c84148cf63f67fe106"
    },
    {
      "path": "backend/prisma/migrations/20260830210000_add_reviewed_whole_paper_ocr_page_blocks/migration.sql",
      "sha256": "7b02f0e71f1ef57ebf15ac501c86abea274ae437f0681a4435059b36bd0e9b07"
    },
    {
      "path": "backend/prisma/migrations/20260830223000_add_teacher_paper_batch_permit_foundation/migration.sql",
      "sha256": "224805283b943e7a5ab26b6df742b2d458268426b3bfc757c711c7034cadc4d1"
    },
    {
      "path": "backend/prisma/migrations/20260830230000_add_reviewed_whole_paper_manual_revisions/migration.sql",
      "sha256": "1a3b644bc5d6d8d1538cb875f71de4103f2da9a6dc455245cfa0ec6ac32d75d4"
    },
    {
      "path": "backend/prisma/migrations/20260830310000_add_question_authoring_phase_a/migration.sql",
      "sha256": "29e1f68ae528463fdbf36b657373e4ea89b454a03333f2926902064df840ce64"
    },
    {
      "path": "backend/prisma/migrations/20260830320000_add_reviewed_whole_paper_batch_kind/migration.sql",
      "sha256": "ec2bfed27c3a6160dfee64e9a1ddcd9e9fea334f8dea44416663f01c51b105d7"
    },
    {
      "path": "backend/prisma/migrations/20260830330000_add_question_authoring_draft_receipts/migration.sql",
      "sha256": "164ce131ec762b394ef3cedc4e4894fb27219de7ce883f4d75ee318de12efabb"
    },
    {
      "path": "backend/prisma/migrations/20260830340000_add_tutor_quality_feedback_foundation/migration.sql",
      "sha256": "665efe2d7d124da577685c41bc5d0b1f916e3ab8bd2dedbc9dd1130bd59c8b83"
    },
    {
      "path": "backend/prisma/migrations/20260830350000_add_tutor_quality_review_receipts/migration.sql",
      "sha256": "ce59f5b1c28e5a6ae25fd5ada382ba88bd3655b22c889c1d3f2ae9c9d92281a6"
    },
    {
      "path": "backend/prisma/migrations/20260830350000_grant_teacher_question_create/migration.sql",
      "sha256": "92d9b790c2c460cb0ad53d7e3599b18add5512b4e009aba2e628e3df97a787e4"
    },
    {
      "path": "backend/prisma/migrations/20260830360000_add_class_review_job_recipient_snapshot/migration.sql",
      "sha256": "32529c638711015ca93ec4efacad0c8890794c888a07efc4009d39619a92831a"
    },
    {
      "path": "backend/prisma/migrations/20260830360000_add_tutor_quality_feedback_submit_receipts/migration.sql",
      "sha256": "dd0deb4c0fd5ed91487652bf4a2c9f8f33fad249a762ae9c6b4f086c3437b987"
    },
    {
      "path": "backend/prisma/migrations/20260830370000_add_class_teaching_review_refresh_event_inbox/migration.sql",
      "sha256": "bf5fbe9775722dc0be67052281432950068b62133a35cfc72fe94be0e5c05afb"
    },
    {
      "path": "backend/prisma/migrations/20260830370000_add_learning_round_task_bindings/migration.sql",
      "sha256": "a38af94162815590382be63573321135a876810b7df07243456d327e21875bbc"
    },
    {
      "path": "backend/prisma/migrations/20260830380000_add_reviewed_whole_paper_question_snapshots/migration.sql",
      "sha256": "9bb0e7ffccd710fd5220711ebd300abcd7def9d934011b4e9df5f9dc8850bdf4"
    },
    {
      "path": "backend/prisma/migrations/20260830380000_extend_teacher_paper_batch_permits_for_whole_papers/migration.sql",
      "sha256": "55eafd5553894ab6924a5737748259e5122d7676adfe95d9255eaba557171b21"
    },
    {
      "path": "backend/prisma/migrations/20260830410000_add_whole_paper_batch_grant_lease/migration.sql",
      "sha256": "41190e3f1b2b3e528f783d33a243d846df9e66c05356b0f7a3c3fe1618611ffa"
    },
    {
      "path": "backend/prisma/migrations/20260831000000_add_learning_coach_action_round_bindings/migration.sql",
      "sha256": "b517629db68de87d66009ad88c26e23941d053bb2fd66fd5014d56089c399935"
    },
    {
      "path": "backend/prisma/migrations/20260902090000_add_learning_assessments/migration.sql",
      "sha256": "71ff0ba8702d34340a9ef89de7dd61dc387bc08422a7d3e7355be743a9e78035"
    },
    {
      "path": "backend/prisma/migrations/20260903000000_add_rag_rebuild_grants/migration.sql",
      "sha256": "952d3617b1a7bfdddd14bb696246b3e1d811578052a9c004d886af6356e7042c"
    },
    {
      "path": "backend/prisma/migrations/20260903010000_add_knowledge_document_processing_jobs/migration.sql",
      "sha256": "4d5d053d1b702c6001853a8454ed76de0ca9c7427f93a3283d66cfae63fb7510"
    },
    {
      "path": "backend/prisma/migrations/20260903020000_add_document_version_quality_reviews/migration.sql",
      "sha256": "4bc2ecdea3ed44459269b32e59fdd0dcc8eea47c761785d8cd10420037da58d7"
    },
    {
      "path": "backend/prisma/migrations/20260904120000_add_class_teacher_subject_scope/migration.sql",
      "sha256": "180acbfb83f3d07a59b227e2e3471eea09a94b74f56903095191c52ac31799d9"
    },
    {
      "path": "backend/prisma/migrations/20260904130000_add_teacher_task_question_previews/migration.sql",
      "sha256": "86e8a36a824b856fedadc78e31d5a6151f6aed18bfc12fe425e2241e513a8b17"
    },
    {
      "path": "backend/prisma/migrations/20260904150000_student_uploaded_wrong_questions/migration.sql",
      "sha256": "d6896952385b352d77cf04612026d0fd1600e78e1fd43015257086ab87c71f29"
    },
    {
      "path": "backend/prisma/migrations/20260905120000_add_chat_instruction_version/migration.sql",
      "sha256": "b541d2ed575b2cae57f92aa5f5417d35b9564d0faa25078ad11d8b108f37855a"
    },
    {
      "path": "backend/prisma/migrations/20260905160000_wrong_question_coaching_state/migration.sql",
      "sha256": "e47c0828bc33d54f4b0575f14405b616dc49cb16e8be16d364d995970edf2feb"
    },
    {
      "path": "backend/prisma/migrations/20260905170000_add_lesson_five_step_learning/migration.sql",
      "sha256": "4ca210adcd409740b14d005a61860a3e35916b93184c8bb2bb3323e7169f5f6d"
    },
    {
      "path": "backend/prisma/migrations/20260905170000_add_question_bank_taxonomy/migration.sql",
      "sha256": "ebfae75bed6414846d60fc3d82f89adb42b549e8af09e104935f2864c83776f0"
    },
    {
      "path": "backend/prisma/migrations/20260905180000_add_learner_profile_rag_evidence_foundation/migration.sql",
      "sha256": "b8defaca9f8a68c0095fe57bc2270f9f2f197f4ccfac1cc94a535624a5824266"
    },
    {
      "path": "backend/prisma/migrations/20260905233000_wrong_question_source_images/migration.sql",
      "sha256": "e659c6aa201a6edec7be80fab432dcec3804ca11b983d9509e818526653ceaed"
    },
    {
      "path": "backend/prisma/migrations/20260906100000_add_lesson_five_step_learning/migration.sql",
      "sha256": "256c2fa240145901f966edb057cc5ec61746748944cd2c5827e340431babb21b"
    },
    {
      "path": "backend/prisma/migrations/20260906110000_add_curriculum_source_bundles/migration.sql",
      "sha256": "d0ab18ace9a102a9738488127c500a0f9538f8ec9177b30a9ce2f54f10e240b7"
    },
    {
      "path": "backend/prisma/migrations/20260909080000_ai_call_metrics/migration.sql",
      "sha256": "6b35d9d56f759f11c6a7b9629ff5a97b03d73c24635a022f86c0c1eaab2804e0"
    },
    {
      "path": "backend/prisma/migrations/20260910120000_student_learning_projects/migration.sql",
      "sha256": "422d86ea0972f668b09db53560006780c3f30016e33ac15cbd7783a4c8ddd538"
    },
    {
      "path": "backend/prisma/migrations/20260911100000_wrong_question_coaching_images/migration.sql",
      "sha256": "aea3de38b868ee775579d4cb7d3042c714d835afb3b7308dbc93f2d1126eff09"
    },
    {
      "path": "backend/prisma/migrations/20260913120000_add_vocabulary_content/migration.sql",
      "sha256": "a95e09e1a0f4c8204a642572b6d41681ec7bf0ca00213d7649da2b09a4b00d43"
    },
    {
      "path": "backend/prisma/migrations/20260913140000_add_vocabulary_learning_state/migration.sql",
      "sha256": "67d2fc6366d5c1160e3d5f2d3d73d8718201a4d068d035ea75cd0e2137fba287"
    },
    {
      "path": "backend/prisma/migrations/20260914100000_ai_call_latency_details/migration.sql",
      "sha256": "d057cdd9dee582829058c1343474955d112e41b76724524b0182585dd86fee79"
    },
    {
      "path": "backend/prisma/migrations/20260914160000_add_vocabulary_rounds_and_direction_states/migration.sql",
      "sha256": "a36c0df1e34ec1af77d28861672cf1f33c3dff352f4a8af1503b952756c54668"
    },
    {
      "path": "backend/prisma/migrations/20260914190000_hide_vocabulary_local_demo/migration.sql",
      "sha256": "c07fc44af8af9ae6fdc2abd310d282199168a67b64e3d5b61e31b84f62ccb891"
    },
    {
      "path": "backend/prisma/migrations/20260915143000_add_vocabulary_round_daily_quota/migration.sql",
      "sha256": "4db3eb9fb659dcdf8cd365ad1bfb8822d44db9866242e13d84ce8fadb69bbfa5"
    },
    {
      "path": "backend/prisma/migrations/20260915170000_add_vocabulary_study_sessions/migration.sql",
      "sha256": "3bf1c055381eaadad8dfa1d28005c194a46b0654d4975ca90f4a73ab4409fe67"
    },
    {
      "path": "backend/prisma/migrations/20260916143000_add_vocabulary_context_hints/migration.sql",
      "sha256": "59907c800e74b2dd5caa68b5723360fff46714c906a7fd425a70582b6ea162dd"
    },
    {
      "path": "backend/prisma/migrations/20260917010000_add_private_mcp_oauth/migration.sql",
      "sha256": "d41d095ea465a38fbadc6117aca0d95369d964753de5cb69fe072f6936deec02"
    },
    {
      "path": "backend/prisma/migrations/20260920120000_create_rag_namespace/migration.sql",
      "sha256": "42474ade1c4b69caba9440f2e94881d990e2187c80328dd9fd9fc2c7d8ec1e63"
    },
    {
      "path": "backend/prisma/migrations/20260920143000_bind_reflection_card_to_five_step_learning/migration.sql",
      "sha256": "64bb7e80c3326bcfaac6a15681f0d579874dcc2e00e5311e96b10c30b61e49f7"
    },
    {
      "path": "backend/prisma/migrations/20260920193000_read_aloud_audio/migration.sql",
      "sha256": "bbfe7ec27014952ef70147f65cd04041e758595713bfca83c5c1474f21a86989"
    },
    {
      "path": "backend/prisma/migrations/20260920220000_activate_rag_schema/migration.sql",
      "sha256": "2b67b3ffcd9843c935eccd6c39d50c4fe27a64a1c850281bf2b2f939b55efb43"
    },
    {
      "path": "backend/prisma/migrations/20260920220000_activate_rag_schema/scope.txt",
      "sha256": "1dae697777c4a209d438f50fefd8917be94710ac964cd5c0e55f3ebb21494655"
    },
    {
      "path": "backend/prisma/migrations/20260921090000_home_coach_trial/migration.sql",
      "sha256": "b63b3466802be98908efe0a319581d81f60a30e0ce941671bc2fac3e8b5cb249"
    },
    {
      "path": "backend/prisma/migrations/20260921100000_test_center/migration.sql",
      "sha256": "3727020341632a413556d21c44a2d9fb1329da1d3b833a175af071e955c3411b"
    },
    {
      "path": "backend/prisma/migrations/20260921120000_add_product_analytics/migration.sql",
      "sha256": "530f3a2ed889f004bbb1ea1d67ab236ff1883a250ce72f994d74ce1550189ce9"
    },
    {
      "path": "backend/prisma/migrations/20260921130000_add_product_usage_timing/migration.sql",
      "sha256": "ceee2924ef0e5bdebebdf6014e89150f5e5d01c186d85426366e3ca02909f914"
    },
    {
      "path": "backend/prisma/migrations/20260921180000_chat_process/migration.sql",
      "sha256": "150c4ad5509621a8d022056b6b30627e6c2ad5393ba77b17f309f412a2f8af5d"
    },
    {
      "path": "backend/prisma/migrations/20260922130000_add_test_center_product_analytics/migration.sql",
      "sha256": "48f95d4c0899d5b7def11612564a6ad14226bf9ce29cbd484c209737afad47d0"
    },
    {
      "path": "backend/prisma/migrations/20260926010000_student_wrong_question_notebooks/migration.sql",
      "sha256": "6f33a7a09d521976f7fb1bdc280076e150275a833112011b77d47e7c18e884d1"
    },
    {
      "path": "backend/prisma/migrations/20260926090000_photo_study/migration.sql",
      "sha256": "57d327ec995c3be0167b0ffd5b3199f1bed031f450fb05fa45c829a8cbcbc71e"
    },
    {
      "path": "backend/prisma/migrations/20260926170000_vocabulary_context_review/migration.sql",
      "sha256": "d24a8574790fe6df2106364a7b4be8d99afee5bdeed3e3ab339ee667a8e9db5a"
    },
    {
      "path": "backend/prisma/migrations/20260926173000_add_ai_model_capability/migration.sql",
      "sha256": "4a597120ee9d79c1e418e2e2cbcbe85b863128c4aa24cf9fa3b5d9105dd2b8f9"
    },
    {
      "path": "backend/prisma/migrations/20260926190000_add_student_voice_input_daily_usage/migration.sql",
      "sha256": "73a8969aef8b609741b8962ed65e5c9ffbd17075db2e8560fcd25c8530f30d20"
    },
    {
      "path": "backend/prisma/migrations/20260926190000_vocabulary_content_version_protection/migration.sql",
      "sha256": "bfd61628b99c1698a3ecf2fe22de0862a8a358d012d12186769a58b432a77f4a"
    },
    {
      "path": "backend/prisma/migrations/20260927000000_manual_photo_collection/migration.sql",
      "sha256": "0747b89c20076106ec1ee626f15ec3142c2bcec3fa0e73e25d95766905fb7414"
    },
    {
      "path": "backend/prisma/migrations/20260927190000_vocabulary_evidence_demo/migration.sql",
      "sha256": "b6013800d5aa9c4c26ce4c2694a4597c6f2aff1e5a1a8b31f735ded03c4efe0f"
    },
    {
      "path": "backend/prisma/migrations/20260929000100_learning_reports/migration.sql",
      "sha256": "020c7f55b508b64d44baf38c21a359dcc5373c199151f4d54ca6d44e258c4fe0"
    },
    {
      "path": "backend/prisma/migrations/20260929101500_report_candidate_snapshot/migration.sql",
      "sha256": "8b202b2f414465781ebb0ff0b1d5eb9be4a8e631f5740c05199f3a4e07af5336"
    },
    {
      "path": "backend/prisma/migrations/20260929130000_textbook_knowledge_review/migration.sql",
      "sha256": "7a9d1874dbef895e7b887d50cec0ba1e5ca220d89814bc2aff29710e43f4a70b"
    },
    {
      "path": "backend/prisma/migrations/20260930230000_reconcile_course_62_versioned_knowledge_base/migration.sql",
      "sha256": "a5c79ba0c9b9d95bbf34b75d8400f11b6dc2eae15436a7ea7d0449f76527fcb7"
    },
    {
      "path": "backend/prisma/migrations/20260930234500_reconcile_course_62_legacy_chunk_projection/migration.sql",
      "sha256": "1a9db4011f816db03d8d1758338da0891a5094468fc9dd7cac5b83ad3172cbb8"
    },
    {
      "path": "backend/prisma/migrations/20261001000500_reconcile_course_62_live_rag_projection/migration.sql",
      "sha256": "fdd37347fcd0cee6e27052674f9592a1bbefd6ff719a829e9a2f580b7afa28a8"
    },
    {
      "path": "backend/prisma/migrations/20261002000000_photo_question_confirmation/migration.sql",
      "sha256": "c28d5562b314c31d51300e9157fdb5ae7511e1971c0603708d1559e7a66620c9"
    },
    {
      "path": "backend/prisma/migrations/20261002001000_photo_recognition_evidence/migration.sql",
      "sha256": "ce3103dc0edbf21e2cd6af0a54ef8cd28a55d343334c8273620a816e3b71b3d7"
    },
    {
      "path": "backend/prisma/migrations/20261002002000_photo_structure_lineage/migration.sql",
      "sha256": "b61ff2462109455981c3fdd0174b18065b6f75841208b59ea4e3197b1ca66998"
    },
    {
      "path": "backend/prisma/migrations/20261002003000_photo_group_presentation/migration.sql",
      "sha256": "938c17e1f882b370193089ebb16dbc5f72c219b709d2e05834aff0c5a9336cd6"
    },
    {
      "path": "backend/prisma/migrations/20261002004000_photo_effective_enrollment/migration.sql",
      "sha256": "d00099b12ada266956f502d16665b0ef29dd017bd005cb51b80adde8feba787d"
    },
    {
      "path": "backend/prisma/migrations/20261002005000_photo_group_view_state/migration.sql",
      "sha256": "a4679d68802c7bb0f1d0a6285ef76889a1760d569032db5dada468b6f7031d13"
    },
    {
      "path": "backend/prisma/migrations/20261002100000_telemetry_journey_latency/migration.sql",
      "sha256": "4c21a1bc628c3355980da09d7f7b1649f22b4563b5740033a4c3f116e7f6e9b9"
    },
    {
      "path": "backend/prisma/migrations/20261002220000_lesson_animation_progress/migration.sql",
      "sha256": "ee4dbbbba7b3ced639716f035d2602d66c27103a90f5d11a284167fa963ba1ba"
    },
    {
      "path": "backend/prisma/migrations/20261003010000_vocabulary_original_order/migration.sql",
      "sha256": "f9a631913d12378c3be9ff9082133ad7596cbb4a8cd7e706ee0e0bd16d37eff1"
    },
    {
      "path": "backend/prisma/migrations/20261006090000_photo_study_client_latency_trace/migration.sql",
      "sha256": "d87baf171fd1a6bb8882d0c3706c0ff09d502116d6ea123e09f74f0f875188af"
    },
    {
      "path": "backend/prisma/publish-vocabulary-context-content.ts",
      "sha256": "af60feed16e9bec7bc4c0a8fbe581d0880180ade725da7b7fdbf37edc80e22c5"
    },
    {
      "path": "backend/prisma/publish-vocabulary-study-content.ts",
      "sha256": "2a7d995feb064ffcd580766e6bb41f671cb5da958403f0e03f517148ca06c2b5"
    },
    {
      "path": "backend/prisma/schema.prisma",
      "sha256": "871d2e3516f6f1d178695bb4ae6cba67a48f2fdf3fa157a3d9661c428d54dbe5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/10.mp3",
      "sha256": "61f64cf4c67d96aa372bb5851f60db3e905d6763870c521564f0258aed1f5a7d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/100.mp3",
      "sha256": "c913e7242c2a4502f9cbd926fbb8f6941ec57fab9ed318eab31411677da9c44f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/101.mp3",
      "sha256": "2dd86b98d96853cf9a595947d99034a502830cc75ec203f76dd12612fb019a22"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/102.mp3",
      "sha256": "f613eed9e86e5e577010cb51becba04b7464754bd1ca58a2ed6f5213d16a1b8e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/103.mp3",
      "sha256": "e6f0db67f1b1aecd04a29aaecef1f6c74f6cd76844972f7b0e1a6ea91b004aef"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/104.mp3",
      "sha256": "378ce414a9866f12c1523aea09d3048b95f5ff4de08310a656c1009945a371d2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/105.mp3",
      "sha256": "cf2e37f872bb225342cb67713d3d4c92f31b740a43e8204adab60d7673b65f5c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/106.mp3",
      "sha256": "49c9f3b382bd18b91f03d1e8f49f472dc4a134a22d613fbada8f99f9096cca53"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/107.mp3",
      "sha256": "0dbbdeb3fe43066cc4877ed012baffa26cbda89b343c61a19bb5132a1e45e0a6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/108.mp3",
      "sha256": "5a1476c7720ff94df9a25a578d4459d778697b2860473bc5567d7d98285d82f2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/109.mp3",
      "sha256": "4fa83b89959d80112a4f296cf3f34ef731a0763084e4d477c76878a4a0115de9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/11.mp3",
      "sha256": "ecb064841f86b4d9cb8f689481af7ef822c343ec4ea1c1e68d060405b351ecf1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/110.mp3",
      "sha256": "2fe11699f4159851e45d6517b948d7604b8c239959b22ef06f66a0cd7b0ff228"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/111.mp3",
      "sha256": "c8d2bd2a8f6f286036674cc997176a9deecdc2964f295b72b20311e891446a4c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/112.mp3",
      "sha256": "61f7aaf3e8789fd56cd0d7820934ecf67fa2d1ceff898a990d31097890c879e0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/113.mp3",
      "sha256": "b293a3f2854f8c09accaae4a40b9d33d0a7ded09e6ef547599c59ded363c3642"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/114.mp3",
      "sha256": "15f02ff7ccea4068331bab84c2be2bf7b33ecb66f686bf404fb21b745a34924d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/115.mp3",
      "sha256": "213207963f774b0f7f4492e49ba9735087b9fb20596da3dd9d91d97733da5ac6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/116.mp3",
      "sha256": "305ed3ebaf85a53b4b796008452180784d90884d5cc79c7f54da8c6a73b462b2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/117.mp3",
      "sha256": "5751e5675d7e2bec0308cb00f89319feef96234df2ed7865ffc7c3fe0b52b8ee"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/118.mp3",
      "sha256": "f39a85b2d10e2b38aaedc2797d25329caac3314742bd2cf96b2493bad4db9699"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/119.mp3",
      "sha256": "4d7b88070bdd399638079dd2d1dc5c3564d0f01231fe25d8e3b2cffd2afde636"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/12.mp3",
      "sha256": "2dd660f8b4182fe4809077d32094e7701d511d281cece2e2a59609bcbab788ee"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/120.mp3",
      "sha256": "77078721660f41c5e523a9e3ba1519bd32e7406538f803b8e94d2fb9e83a7d40"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/121.mp3",
      "sha256": "b0ba10e2a0250ec1ef4ceeda6b60b31b5d6528632188570d0804ee99f74d9da0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/122.mp3",
      "sha256": "c4e0e68268c0b221aaa8fc80e5886a9f67671a6fe4ce586b843e7e21aa9b9767"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/123.mp3",
      "sha256": "a563c5afce4e3510a2b0553896c1f8513ead652b7b8dee0c4ba4301a67fdafe2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/124.mp3",
      "sha256": "6661050a0496166363c21192029a0fdb6f72adfee7a5db60428fd8c961b01515"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/125.mp3",
      "sha256": "ffa3691bff12fc77d823255a6e5f1a1298938c580b411a099ab2c98ba2b22685"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/126.mp3",
      "sha256": "0182b5be0d632173c6454d36881ebe333699f6fe3342a7e50488bd06c4671b49"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/127.mp3",
      "sha256": "e1c62f89c59cbe9cde69dde2c2cbc0c2b842930ca5dce56f50bd8c213983dc5f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/128.mp3",
      "sha256": "7cf9fd8668e647bf94a3d3d378a0934994e1038872735f6be326ec62eb146c9a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/129.mp3",
      "sha256": "66e203a8ef239eb134945d57d20fa7ba9c3ce4bef25d324031131725ff28c6a4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/13.mp3",
      "sha256": "3fcf7221682eedffe695b1e4699eca9108c27e440e1593905966dcc36a2f7c0b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/130.mp3",
      "sha256": "5dad9af5ba8a0f1f3b9fd1dec4a1a8e5eefa6db19c8128ef83e1b6adaa45cb26"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/131.mp3",
      "sha256": "4391a5d93e3946c5ea5fe74fe6b4a469021723f01f5aee171fb1f00e8ec0ac37"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/132.mp3",
      "sha256": "3b78ff94cbd7a35ee6d6f5c0c1ddca907e2ab80e431526c9994a0ee5d5cfe4f8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/133.mp3",
      "sha256": "be703025cc0124a75118375882711134dca111e7dcba16c18a7f89f60a258761"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/134.mp3",
      "sha256": "b44125e06f3e9cfab27a522dd0342c9c410260a7178d2a984cb61f991321a864"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/135.mp3",
      "sha256": "cf8ed58dbf94b4aaa4723c4e5e7c6372fd16747ca37d184c34131da81e53a92b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/136.mp3",
      "sha256": "592507dfe601d4f0c494e69d9350933ca503e564ac09c881dcc0dc87d4ff9830"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/137.mp3",
      "sha256": "8f6f4cad0df067e5ecc7b5b4342ce47f45da4e4df6a5aaea998e4733ee06d913"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/138.mp3",
      "sha256": "010e5e80ed8f8dd43236b07e6f9227a9154b827e2b3b1dffc2b0de331d394fea"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/139.mp3",
      "sha256": "fc040bd79eb0b555214fd0a806da1e5c3e4817bd6156046e89520546bbfd05e6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/14.mp3",
      "sha256": "b330f6340bb58d718d46f8a98f150a657dc144585bd94a4dbdc9c6954debf8e4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/140.mp3",
      "sha256": "8654da9320e1c52fd7ab941609604543646daa0aa426307e41a2f6685539cec3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/141.mp3",
      "sha256": "daf9cc9f3ec5ff86be2d943e9f8c17631ad85417d9acef220b6e6647754d1b58"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/142.mp3",
      "sha256": "850afd22b58e93bac4eef7d0e0457c752315eb3750bba748cec2f7d64eeb4fe3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/143.mp3",
      "sha256": "f3436bec193c219ec9229ba1cbb0cd210c6214eeabffaf6731e72b9bf890ce6e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/144.mp3",
      "sha256": "196ba2d699d74124fdc48e2435ba88a464a620d3e0029d9b2969d1df6c5b3a4e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/145.mp3",
      "sha256": "f2d9ab53aa6d0ffe6e2e761e88fc7c7ca5e9abc4e15a825c742a2420e42ec116"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/146.mp3",
      "sha256": "74c2cfc92222d03f0e0e3c3f1c73f16c1aa67ff0dc5a08e831f124418063892b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/147.mp3",
      "sha256": "b9eeb531b62322290606f491ca19e2e83751381c220fe5b385f64cd0e1f82047"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/148.mp3",
      "sha256": "8792889bb44472e78120d117302ac880c829b2ea66c0e2852b48a9471eef1387"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/149.mp3",
      "sha256": "c3336cab4878bc6c62604a5afedd2938a15c33d283ce8a87b443f286fe0a48df"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/15.mp3",
      "sha256": "4462960344c6902ffd031ca34d14923d39ffe3bbc6f38a03017e1aa2b972ac65"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/150.mp3",
      "sha256": "09ad174efd6fc43b9de52128c56a32c81aad09ed2e10ec795990b602df841c8a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/151.mp3",
      "sha256": "566abeac2fbd3453e413cba7a0a3db3b5b60467efdc3524b913991619f533369"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/152.mp3",
      "sha256": "572d7de0cdd68bd622ff0cf4e6d7164f766f72064bc944134d3ac4d09bbe8a97"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/153.mp3",
      "sha256": "fb67a2225c6857f9261b82d8dd479e328a7f855d7cd32d07f889c31909d87b2c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/154.mp3",
      "sha256": "72250fcb32427678ea8788cd2d8321bf31d18205f61aac410f7bafb0a45bed4f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/155.mp3",
      "sha256": "bf463db60b2d830b6d9954a969467b1117b0728c387525cae55bcb7381747611"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/156.mp3",
      "sha256": "02dc381abe0a29dcba690229f9451fbcf02c8c6cda3939d0ffa62b94396793d1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/157.mp3",
      "sha256": "d5b0bf72d56314cb33172699a2b8f5dff67d4d0e15fd3f2abfe07bb55ac940c6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/158.mp3",
      "sha256": "14d86aa45f188b8d85776cd7cc74a91fcb0d7b2d58bdee8c20272b2673c80b63"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/159.mp3",
      "sha256": "476633be438663ef4f2f8dc92b6211970488dbf04afff10482ccb4ffb12fc7af"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/16.mp3",
      "sha256": "b20f628e6ec4d397ad34f7951698f2c8483632631017bab244fa481d0aa6188a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/160.mp3",
      "sha256": "ce1a9c55ee4d889be4d879c205b212409fc254d29a6acd895116256ee0093c2b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/161.mp3",
      "sha256": "b2629ee088d918d7017d994148275ec644e4af69d91fb3d4d14e77163dbbef18"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/162.mp3",
      "sha256": "8fd64d2b9c1714c876db84806e8b65218e1f2ce1e4cdc1a7d445e0e9da722d26"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/163.mp3",
      "sha256": "1f835a5bc90cd9faedad4c018798bc02d756995591fee651c1cd56d3d63d4391"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/164.mp3",
      "sha256": "662132a3f6d7fb44dfddd5014078cebff770b525ed08dc39d7ccc5ad7521498e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/165.mp3",
      "sha256": "9b72b48f66cee4e03b59d09d2d5822e0087dc27da23dfa3c0cbaa1f6d84897ed"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/166.mp3",
      "sha256": "74e964d95c99e8e46bf7b8001d4db6f653c2756e883c5a0783512fd17667c782"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/167.mp3",
      "sha256": "4e42ebfd02b1e69d60185c2ffed759fd4018f62a92529353c80703006e47e2c1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/168.mp3",
      "sha256": "9e278dcc27c4d1da0d90c613ce8957a3d81045e6cf472e11aaf9ed891ee70a8d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/169.mp3",
      "sha256": "8e29984849537666bf633242265770abdb31453c0a1428689cdcc70620971a2c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/17.mp3",
      "sha256": "cba59bc5de5099dca69d5cabe5c2b94804f298802d4400f73a64fedcc3b92022"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/170.mp3",
      "sha256": "fa80ef681bcebf62debce8530b436992d22b9e72c4a4a75bc6a6eb9b9329b5d5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/171.mp3",
      "sha256": "b796150231876dd1515a348c6cf64069c32d83b4052b60869a83a644acabe982"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/172.mp3",
      "sha256": "aa7a09ec665e68932f8e74bb131371604b28431212220ccd5a815603252999f7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/173.mp3",
      "sha256": "b40d9ebd33501e2a4a835baa0f5ba00eaa538dc350d5c8fd387fc883bb0ef5b0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/174.mp3",
      "sha256": "8d269143d96eead08b46babe93163eecc679418dffd2a97790b5c0706df6241e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/175.mp3",
      "sha256": "1eda63376825c6ae4cf84f621ebf45e6cdb80cedfcb769244a26c1ada2aeef1a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/176.mp3",
      "sha256": "eddb263b1ae79463488df2b4ef9b661674f6d5e7eca3fc3814d0d5722e1378ba"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/177.mp3",
      "sha256": "24576491aa86fc3014800516ce19fe6ab1e541e831cbec2cd785ff83db2c8ea7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/178.mp3",
      "sha256": "a0e60d3576f6c22a241c9d353c6521daf1df01ab5ea09e8faa2eb9d03258c40b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/179.mp3",
      "sha256": "18cb83c59c25c4a83430f4dbdec2490eee7aa7c9bb3d5f3618d32de544176276"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/18.mp3",
      "sha256": "4f906a23c3e6f09e8725b02373c765c02916e0874ab9d00b4987f27a0a2bf3e2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/180.mp3",
      "sha256": "e528a7c31488e18b7df037fc73254ae87c9b7a20a143af7ac45c00219550ac0e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/181.mp3",
      "sha256": "59e418fe754ad01c14502fc3a34038adcb95897c5c4bec0060072f90b104b637"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/182.mp3",
      "sha256": "ee6841a9178ed2299454b6753ff1914f5f691a69737beb5d9bdf4455dc8987dd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/183.mp3",
      "sha256": "2da8605ed35426c3474a78b4b39aa4f2bd4dbffd016b98985f042c10e150ffb5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/184.mp3",
      "sha256": "d48c152dca50f70e6c081fae544e3645840ded018e9ee36e9a4e809c446c77bc"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/185.mp3",
      "sha256": "90724bb38a911645401308e8368a70930badd5861672f81a59206ba1a5152734"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/186.mp3",
      "sha256": "b54d4c87c8ce49f2a08207346a6e09eb3207f42d9b7764b58fd0d0bfeaaf2616"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/187.mp3",
      "sha256": "4e492f966b10a0a8ebeca3950791536959cdc50fd862ff85d175237472818791"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/188.mp3",
      "sha256": "281f7572e1f388bc2b4a515d71482c14c12049e775b23ea168885b9abcba9922"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/189.mp3",
      "sha256": "d01b98441653dd34be9fa8410db20abb9383bee01a5d585c5150a75fbd2800c5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/19.mp3",
      "sha256": "aac69a63b5a27ebd1daaf851b555e08eeec62d80ecb7987f39e1e99aed27f18d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/190.mp3",
      "sha256": "b5862fd17d6c97ab84333acd4d0cc643d47efc1a452b03b01a718dc2ebec929b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/191.mp3",
      "sha256": "05b18628365b3fda1479f26e66792f39907e7c91b0cd248f39fde60fef6e7126"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/192.mp3",
      "sha256": "6ae53f8b6c0244e58dbd90054ce0c0219ebefb82b9f2af8b57a6ce623cf7360a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/193.mp3",
      "sha256": "e39ff6f775c880e373ba49eaec87c9a6ebff93b1022e5f4766de9c695f7656ab"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/194.mp3",
      "sha256": "72ea07e392551d19038591ccca37b069ed1e648ca760ea15e696b1da5f4a39f9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/195.mp3",
      "sha256": "6faab4676c942ac69f9593116314590b0ab61d31ec328ad9134dd8458de66876"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/196.mp3",
      "sha256": "3b1b8f82576ff3c0fe3d8ba55545d88e89b52f33daabc93a95bee07813650cc7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/197.mp3",
      "sha256": "cf0ab87535bacc6ea6ff9d5ba3c61c8b663a9bddc1f2b4b3e0c51120cb001fbd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/198.mp3",
      "sha256": "217bc4bfd97d6f8cb819cbd8fba56c0b3c8949fe8b4513f0b41b95038d9a7894"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/199.mp3",
      "sha256": "05463591dac22d6813d25450da674b7e7fb9b148b16cd1f0cb13803253da0584"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/20.mp3",
      "sha256": "dd3ed0c4f08d6500db96dd801069e84678404b007207a1660fa45c4d0fe3355b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/200.mp3",
      "sha256": "7ae0369a4e209282de2bc92206d031fd527469a0ff5a96bc7bc67dea31910c92"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/201.mp3",
      "sha256": "efe0fb967e3e9257ce57e403809142c82d946363c786ef7bd2c7d2a2a60e8778"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/202.mp3",
      "sha256": "193ad952b5a82314f9ceb77973025d555549c2bb840ad532a6de1f05e1e8755f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/203.mp3",
      "sha256": "a5627a84a831e8ce8fc720f5aa7a1a4b0a07ea56ce746c2163cbaf436964ddf5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/204.mp3",
      "sha256": "c87fd1d273508db6406fb6622a0ca5166bf2c4c855aea1d11f9bf3eeaf01d972"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/205.mp3",
      "sha256": "361a1e3eb60e3faa0247d8faa7b1f046520e96454af46d8a90786d863c1142c5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/206.mp3",
      "sha256": "9431b15ed64f1eacace11d21231a8f087453171ac67e79f5c4b49034158e30dc"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/207.mp3",
      "sha256": "ae197d0e64aad1039ced23861abcfc74c507be555c13033e74518bad595b0eb7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/208.mp3",
      "sha256": "08a377010ae515602e27c9f2d832a202452c41366d9d0caa1c082645c79132c8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/209.mp3",
      "sha256": "399a85ad8d6cd88a7486dc4f0aee1090db125c280bdc5d6f55a793464d910067"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/21.mp3",
      "sha256": "95ee2f7b66b1221df3c56f5c2bfb00ad989e16227eda25e900a7487ce3263141"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/210.mp3",
      "sha256": "432afdb35e187673a69ee0f83f4b4035631a99ffad2152343a90fd335370fed0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/211.mp3",
      "sha256": "583907e168a55437a776eda7414cf0b1858897f51967bf2edf2925c29d2f5732"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/212.mp3",
      "sha256": "62a11cc759b4026c45834538c3b942dbbaffe3a9999db2867039c7a32f18f5cb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/213.mp3",
      "sha256": "b3ff142cc452926b5c211d512aaf0e3544b555aba0d1be965148996835693c0a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/214.mp3",
      "sha256": "d8105aeedb376b1c7e85e7e197526a6793447e6c9729ab278859112afcc51b41"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/215.mp3",
      "sha256": "ea1121dd1f946a0af4d4728f803f0bc94bc83b7052b25a8cc5bf6625fb39f87f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/216.mp3",
      "sha256": "a46e50cf1eb98fdd021672b17acfaff55a4b4cab9c68ffe105f0e8c4f33974db"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/217.mp3",
      "sha256": "ec4c96bfcd961006064cd363f5ecbb9545292aac424b69b07c0ca82a045f80ee"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/218.mp3",
      "sha256": "4b86f6746476732a71085eba4da8e3c7464d5ea80c11ff375e551cdeda0ff839"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/219.mp3",
      "sha256": "a023f5065bc33c66a22a77ad76609f6e7d0c2aacf53b625dce4e003447135627"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/22.mp3",
      "sha256": "a24eca2453737631d9277238bd2e1b4475db6fd383774c23cbfd21d5fe66c968"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/220.mp3",
      "sha256": "10c1fd182532f2dce9d6c014d2642258f5c9acc7b689b1f19916c2e8bba031b7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/221.mp3",
      "sha256": "b9da8d9c3e3e8d1639921ef46cf91d11b6f5d565569054226924e3112645a499"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/222.mp3",
      "sha256": "1cd4b3a883da39a93c9b2d73c2cae37c9a7c97c3bdb7afc09665dc2a233deb4d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/223.mp3",
      "sha256": "2d8dcf6b9cbb379dcf91fde3d22110b12ac466f6d6f8335692040f53a6a7dbf8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/224.mp3",
      "sha256": "e19210bd3f1fc6c52c6f3089a8c217b7f6c63776995adddf9e59eec1a8f51f07"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/225.mp3",
      "sha256": "06a01220236d758535f3dbe644e595e6e65c609d26c2abd5a807e0e867e8e68d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/226.mp3",
      "sha256": "c396118c88af3f0400edfd32c6ff0eb170c94cfe6a281052c60cc7d2fe57014a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/227.mp3",
      "sha256": "694307addd080d6ab79efefc9084c1f5671efb96588204a73e713c278e729c19"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/228.mp3",
      "sha256": "81bb83d12091d5d743ae9dca05af2e43a0400754938931e703ec2a50480fbe9f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/229.mp3",
      "sha256": "ca4ac249a1ab858f878c9303253b4414a4470a101a37963b75f8ca0ea76b9641"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/23.mp3",
      "sha256": "7f000598c53908d24e968f7dc582c221fbf240ef3292e3a27f9528c8129d13ce"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/230.mp3",
      "sha256": "970bebbe0f4502703654c0df8e6b95056828e695ef3074cdcae0a66e652ff04b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/231.mp3",
      "sha256": "7dd434e74a6bc5d2a5417b596217d442823b582fead3c4b3b2809e64f84e8c3b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/232.mp3",
      "sha256": "fdff489d5808acc1c93f5bfc01afc8a72966c61fc9481baf429665a9c540d9d5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/233.mp3",
      "sha256": "9da42c06cf76279b7fc54501f4b2bbc68deab1bc3ad025b728bac8914bda7107"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/234.mp3",
      "sha256": "964711ebabea4717a944ea39f0b45c3c1615693cc35622efc20b91636106807a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/235.mp3",
      "sha256": "b785798045c9ad49e6a46b90e90eeab1fcb12c7ef91e2ead30c740a58ba3b7f4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/236.mp3",
      "sha256": "f092834bd6bd32a34c5fe9c7e392c646909f0f8e61392ec4b198f147a0e49387"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/237.mp3",
      "sha256": "0568ac25033f27909879e453b170f6eef5577f999a16c6c4568c501515edb49a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/238.mp3",
      "sha256": "8a47a177e813a2c033f6355f58baf7bbd3bf9da7e052a503532d769c6102d7f1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/239.mp3",
      "sha256": "cf6b531b5c1365b20fc6b5ea06030fea126a592dc171a0b3785ab298f9ff74e7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/24.mp3",
      "sha256": "6a45c8129084d32a3250303087adaa64da2a9225580771c7344e060baf8d20f1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/240.mp3",
      "sha256": "dcdae56284315935ece908cfbc6aa3caeaa4fc61abe785516ea5ca11e5770ada"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/241.mp3",
      "sha256": "7536b10d4a96170aa311b21e0b6e98639c43391d72c2c296d37033c05bfce570"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/242.mp3",
      "sha256": "062edee0467b6ff444b5094f7b36faba847ce604795f1e5580461c562bec33c1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/243.mp3",
      "sha256": "528a7060e8a1c2b73d45ea9e12db0b1b204d2e16c9a490449b9972e8f1e24585"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/244.mp3",
      "sha256": "1945e9530406f975a6913e9d7945ce0aed2d02f18508c0d7608e92f838a6be9a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/245.mp3",
      "sha256": "f67eff01a50690832a4a9431960f4e80292de492fd0a31e46948b4a50e60e96a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/246.mp3",
      "sha256": "b712e714241b9a48ceee8805539fb1acccf5be55279bdeb244728c7f95c64797"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/247.mp3",
      "sha256": "40e21a6f82426bf5c4be121ef816572a5900001ece22dba24b95d53371f536f1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/248.mp3",
      "sha256": "dd75c8a6b1c275e76709b06402f19b7e70dbcdec23f9dbc405184de0c4594e20"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/249.mp3",
      "sha256": "d2ad27a58a4d8e3dfd705398970b2f654a9f188473b3ff022d39e9ae87ca1f22"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/25.mp3",
      "sha256": "857bc6d412c99255bc2e955c09fca3a366dee7098e1f0d388b2ec887ce739fb5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/250.mp3",
      "sha256": "59084a1f31b829c2456fcd83bedbc95b5c47811201956458538de5aa3cfdc61e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/251.mp3",
      "sha256": "694e81d94d54be91f4d8764e57cca4dd9274354beb02fd32a8cfdd6058c8b370"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/252.mp3",
      "sha256": "0acc4db3951bb1dbb72706c9c95518628bebd9f4ea7e9a3796f8dab32165fdcf"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/253.mp3",
      "sha256": "97a1174c8c17a30d4f06cb903355f85e989d88ef1cd744583b757dc1f1557380"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/254.mp3",
      "sha256": "d6a784794223e69ce01a19d84bed904117053aa843e5afdb2f0d9574c4b75da8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/255.mp3",
      "sha256": "24c50c38db86e4c17bfaa6f52c30981029820ceae138fa8a01f55e4b2851f84f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/256.mp3",
      "sha256": "6c56d532b87ef4502319f964176921ce612fcb828a399d8943056cc47d9780a4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/257.mp3",
      "sha256": "ba930e6bf4a975cfbd5f475d427d708bbada663264ac973388d23b37f47aa874"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/258.mp3",
      "sha256": "09ce0400e86f92cebd87c12ede40adca5bf73bbc3c610ca57fbed6c5e47f6856"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/259.mp3",
      "sha256": "40c33ffaa5e187e10c66710ddf9d64e23671630f322463160a5ba0cdb927adb4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/26.mp3",
      "sha256": "94b22823e4935ea891c38aee4a363ca899ddb0e1568391c96610371cca8ad0e6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/260.mp3",
      "sha256": "77078721660f41c5e523a9e3ba1519bd32e7406538f803b8e94d2fb9e83a7d40"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/261.mp3",
      "sha256": "83d48214af49707dc675b13de2075cb2dbd5ff010fdf20378696d4d6904969f5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/262.mp3",
      "sha256": "8038ac9a07f5c62bb48a4150dab9d65dcbe9b04f86af130f6d91bbc42ff720a6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/263.mp3",
      "sha256": "09e4f6a7a141dcae5a7f8cf30a98d0eb5df225a305c6b80e88a5a99ffc62d63c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/264.mp3",
      "sha256": "d6ad0d31b66bf1b7349e7db6d3a298d6d076507de809f5bbe9112b71f35dd598"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/265.mp3",
      "sha256": "3e9cf8c8713cd4fc8c50100e7156dad7cb72ead01f83e19b389806b9d8f8eca1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/266.mp3",
      "sha256": "20968a56aa2c2debdb9825a13df6f71700c24463ef31ad237b3a218f939ac047"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/267.mp3",
      "sha256": "ad276467c158364d8784322662b820cfc51ced0b5fd86c416ec437458ba8139a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/268.mp3",
      "sha256": "8dbe888e3a02f4f250188093603ac24e64863c59fbb68211d788433adf168011"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/269.mp3",
      "sha256": "ad1dee63ee29c740d500ce6a1d0c18dc536f97c09df75c6e423b48868aa57257"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/27.mp3",
      "sha256": "6d6f602b387da513f3c4b14b632589eaecf44bcc4c16cd1ce8c678b34b0bb632"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/270.mp3",
      "sha256": "297b90c398a3346757a6e4ac2171f1a8a5d4a4adf349445c8473e7c52e112fac"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/271.mp3",
      "sha256": "d23d25562eccd9d3304dfbb6924ed1c53eac89eebdc80b3e021919b200917408"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/272.mp3",
      "sha256": "6b18c9ba9808fa2993070a0426ae7c4a92edfccf2e5eff453a173e4725d034ec"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/273.mp3",
      "sha256": "160613bc1116ad126a609191620371b02781146b230fe1a0e4b23524b643c1ba"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/274.mp3",
      "sha256": "5c444e0ff13cd0c4c2bdd820cfe6489df51a3cba2624b69bce9839093f047273"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/275.mp3",
      "sha256": "ffc4d5121a28fec14f2af7e28469f8dafe268372c6c1a43108bf795e79316cba"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/276.mp3",
      "sha256": "584dc959f5f1578330acb4b56e344c68c26bb0b9cad59e8b2565b8143f33fad0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/277.mp3",
      "sha256": "3f8f990b281aba96f9c91d6b2bdfe17fac3348a1ae2df136a8173614054fc33e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/278.mp3",
      "sha256": "a9db7e6208a33d62dd5a96d5ed6d671dfe5da648684a821988cfdb062c2a5bb8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/279.mp3",
      "sha256": "ed86fd6ba2cf563a50f6161940bc556bf795bde6f3b5ed673144b5818967944f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/28.mp3",
      "sha256": "0af372a5d891aa696748fd4263b6ab5acda0cbe6d33139c08197322d31765f32"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/280.mp3",
      "sha256": "b851e1f1139f201ca407bc5cef65b4ef973ca12f733da8224bb71ec6bd38329c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/281.mp3",
      "sha256": "58f526d82f674d28b3b483e39700a9acf647437ee17446d320434eee09ec15d0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/282.mp3",
      "sha256": "20db7b05f5171cd09d2549be291f51ef89844d8b0b9e88ed9e6c98081db9971a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/283.mp3",
      "sha256": "afb755147cf5dfb88ab72270212d304bd81cb3638f18509b3f26519b1b77a7d8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/284.mp3",
      "sha256": "3d6c488914f4e2eb730c2ec502766f31447ea2d23f1ddc9b28119e76aefdf162"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/285.mp3",
      "sha256": "0a921eb18e5ce39beab63f9e0f93a9d1eca69f66a4feb8ed8b45bffe3c2a3d1f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/286.mp3",
      "sha256": "e1910fb0ed31f885047628f174161ac7119f1f8123c3328d3b35b54737354729"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/287.mp3",
      "sha256": "26ecd6686d13330f5ec2c04ed373299f271c330f033e7ea2da698f8e651e8394"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/288.mp3",
      "sha256": "7a8575cf861aaccf287f6ce6697802e0e55f11e274335b64c370308641e0fcdb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/289.mp3",
      "sha256": "92d08f533f51b1ea94933de64aaad4a8f6effe2bee401a18f48e9016660fee44"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/29.mp3",
      "sha256": "a0b605eaaac4df96b1e90f418c50069338d02b02864747986c444759ea0d65da"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/290.mp3",
      "sha256": "15a8789e51f6f9d49b92719aa6e6936de966d44c8b1697c994b9bfc303072334"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/291.mp3",
      "sha256": "9a24d247198bffadcae7386e1a213fde818b6c8b794da74ade1ee72509356250"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/292.mp3",
      "sha256": "ea652987ca7af72097ecfab06fefd647979d5e9ff1aee3cf808b128bd8fe676a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/293.mp3",
      "sha256": "10a0b1a8bde69482aab4cfa46d604e403c6fd4d18eb1421ccdc7b86147f596e4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/294.mp3",
      "sha256": "ed576b32a4ecb2a6c743e1022c0efee5eab3c1d78f3583790385c58cb60b6ad6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/295.mp3",
      "sha256": "cc06e546720baa6ee428049b445cad1d5faee86f6723e65c6fa69f250df36d90"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/296.mp3",
      "sha256": "d8395682955a37853c81f4419616915c7c1c7560ab970f6951a5c92ed96880bd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/297.mp3",
      "sha256": "845aa461f9248fc699adfcb839cf45eeb69d4269483fcc4ea4b09de30e7689e7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/298.mp3",
      "sha256": "6f61a9d780ce4049a4241fe5ae6b59b2d21a629a258adbd5dc85e29ef4fa05f2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/299.mp3",
      "sha256": "1950e52eeea506ad6cbba17ad070db95237092490d6bf23feebf95c867ad92f4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/30.mp3",
      "sha256": "ccd5b5ee0d28dab5e679e03ae9aeb76276efc5fc3db7df28f5fc7b88094d9be3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/300.mp3",
      "sha256": "c9073cff9baa9f32ab8ba036fa531d9dfaf4be0ba0bf0c3ad60c47043bb8792c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/301.mp3",
      "sha256": "bcc6adcf3a801bb98abb91df868947e0ccec2fb58ff305e4fdd134c03c12033a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/302.mp3",
      "sha256": "4c3eca4cba5008af8f5dcdddbbf7a22f81442838a5eb5234a8c5bfe719f15c80"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/303.mp3",
      "sha256": "0874c7366a1de92750d4cb949f5f19fb5f9db92da389deb74746687e170e900f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/304.mp3",
      "sha256": "5d4ceacf31f4a8bac7e25a9a8a1a88c1fee85e69b6c42d6d30ca3d3420266338"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/305.mp3",
      "sha256": "514604827b379c8a3254d724ceb03360e3a32b5db9d9976aa8e62bff375b393e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/306.mp3",
      "sha256": "4aa696ca9038246512f64e20acfe46b9a40fcc0da5bd74bea4f2042c513725ac"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/307.mp3",
      "sha256": "9089440769310e9bfac35fccc5b9e5157f74db6711a76b27510e4675165f27c6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/308.mp3",
      "sha256": "779747c8b8ee428ad1a69cc61f2c7867f3215c125efb56d755e995091700533a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/309.mp3",
      "sha256": "392facbf1517d6265db6525251e0f575253aa73dc942952550c7b689620b15e7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/31.mp3",
      "sha256": "1f099d13433e9cae7e14c25041ba764e66fcf9370789da6f9cf4d7211f1e5780"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/310.mp3",
      "sha256": "c5e7aa1d7de59bc34e696a3e8b6436314c3bfee4ed244b69c80fa4a6125c6934"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/311.mp3",
      "sha256": "c81f21935b90de0bbf5ebfd88ccdea9c7f2b73dfc945eb487803dbd86b999979"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/312.mp3",
      "sha256": "c7256ed453167fed3d28ae5bb24aefa0df63b155f4e6ab2dac89bd9e41738d8e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/313.mp3",
      "sha256": "3c31b87b2ddf1ed20875ac4557dd2bcca3cb6e5d9f526b0f941c9a4570b59eca"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/314.mp3",
      "sha256": "7c2ac61fe1fb0dfa2dd134ff67bc44a4925bbc3263f00a566e26c42571f49027"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/315.mp3",
      "sha256": "c29fad9f588fd55b58602d66d187cb0a698999927948b4a4d66f1c9474f10132"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/316.mp3",
      "sha256": "778dd00fa76e8bd47353aa8306acad310ffd2469c7a2a0d7362caf1728d191ca"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/317.mp3",
      "sha256": "62fff5604e4690302d1cca2645f01e5f0e8a4b53fcb8cc26fce818b4dbdf17c5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/318.mp3",
      "sha256": "89c36eec05480fde66b76accb5ac1cd43f1043f2e6bdb78d0f7d17fe056cd255"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/319.mp3",
      "sha256": "0d63aa09da7f545c22810d2d37b5689c329ede2a67934d1c7d115cd83a8278eb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/32.mp3",
      "sha256": "158a0258b8b9ec5d7759398af6ec62c1cda458b640614b79093f669bfd4c74c9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/320.mp3",
      "sha256": "83439c3b932d109a9132cd3a218a941de5899e9ddf787923e45d1ba9bc1482d4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/321.mp3",
      "sha256": "5cf9061a906f53eb01f65261c4478c276eb80c8be2a7e1223fd809805b52acdd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/322.mp3",
      "sha256": "ca963d591e0531080495c6f3b1afad8cf48397184101daaddd657a30dba332eb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/323.mp3",
      "sha256": "d814b0fa5d49fea39e50bae702c00b1454c875dba2cf36d37b72d08a0bd0d146"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/324.mp3",
      "sha256": "50e64f2764b41f7065090fc0689c0c3e50f62efd425cfa88a84c7e9fd6e5e744"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/325.mp3",
      "sha256": "48039e49e1cfd712bc7d1cac382c8608afc5cfb46396dedf77c073c42c928eea"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/326.mp3",
      "sha256": "5f3db2d9bf15305f251ee559676ec5b87fb992b8498503de63742603b5561389"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/327.mp3",
      "sha256": "15b1680aecf7476fac0fe334589ff9ad1d9f52647f1af7af630dd03f8cabda20"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/328.mp3",
      "sha256": "1e8352ca235410e17db6b59a13d845fe3f91972d8c5976ea0ca29edd0a67d4b1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/329.mp3",
      "sha256": "36453addaba612318dd61b70fcd43b45b6168792738ff1611a4f38e4664df1c1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/33.mp3",
      "sha256": "6ac88d1a90563f1733c2ab48135458026001ecb56d2c1c2e7a631889437b00ae"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/330.mp3",
      "sha256": "f59dfd0bdd77b46d6ff1532f629bce43c907b00a3f6c045da2d18cf808b611a6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/331.mp3",
      "sha256": "2728e8d728aa69bb65a7451bd13c96f3ab17290defc1ba26089b4140a6043e73"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/332.mp3",
      "sha256": "90b6afba1e3bd82ffeee30b0f3bfe9468bc35589b7b10e9e1099826b6184d7d7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/333.mp3",
      "sha256": "ff72dd773348e280a7e957bfe99223ebf89b3a01d0803c62592e397328ee6169"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/334.mp3",
      "sha256": "262a5c3aec0cf8188b5c0c92e9c6a22232979292dc36438e27c994aa35b1adee"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/335.mp3",
      "sha256": "57b6679c7cfc6e84d9e48df9657bd79abf9aabfae7dae266661ff3c133361962"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/336.mp3",
      "sha256": "157bb15b28fdc48fa398ae07485aff937c7ff96238e04f56dfcc35cd1e0130fd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/337.mp3",
      "sha256": "d53587cbf2e56e07e1c45885d60410f87c8d2b894ab51c2c8e17d57c02fe9bb4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/338.mp3",
      "sha256": "0d1ef6784ced56ed3acd5606894932556399c323ef48ea091bafa099b03bfd71"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/339.mp3",
      "sha256": "332865b1fd75b59f5a0bd2457ba9dea2899e4f072be19b6108b45840ae48ec0d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/34.mp3",
      "sha256": "145be67cdaa94272aa53cbbdde83474b1a8c6b660adb98f7977cc87c38f5a4c3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/340.mp3",
      "sha256": "0f90d8db4a8d8394044447f429234242c82195c4bbb797b535e42bf874d8131f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/341.mp3",
      "sha256": "2d341901bc7b42ad57a3da048dfc7ed7aefa077152236de7248b8d223913be1e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/342.mp3",
      "sha256": "0a5a138717af06a47659a48fdcf300655f5c23c99f67006780a65edd6dacca91"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/343.mp3",
      "sha256": "54fba9c057ab9f89649129d66fde0aa015d76770ce5e5686c1cbe96c49408c55"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/344.mp3",
      "sha256": "f3342c5706537f1c91fb727c62b166fd62eb34b4107ea393c3307abd12006366"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/345.mp3",
      "sha256": "8898cee351fd969498bbc3cc8679a1c2d3d9bab36e123ead8b5af431dec231cb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/346.mp3",
      "sha256": "97bf28df5273da27cd2ae2c99a0231f8fa355ee55116905c55e29d1d4cfc4483"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/347.mp3",
      "sha256": "3835e371572de7b89b1e3eb1b79664a1b4b9d5727f9be3958ad3306a7ca34dcb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/348.mp3",
      "sha256": "7206382552b0f379200a6d93a44670793d86f3f3d3f877d22bf1095705ec87ae"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/349.mp3",
      "sha256": "6444154acb7604e7a3a80ad45cce6730536840e28d65b077859c30b7ca1812e4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/35.mp3",
      "sha256": "4e97b54fde45477da08cbbfd355a11660aa16b6fb1ceb1c98d1c7113eda34f55"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/350.mp3",
      "sha256": "066d950a2d023a1759fb379f70106c144efd2d549abe987bafea9a735844bcc3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/351.mp3",
      "sha256": "9aba8bb6f14aa240bbb8c74b240fed853941c0d21e912d410b38f222647f4651"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/352.mp3",
      "sha256": "4fcba6d6fbfe92da06b1c15f8c1236713dc6f8fff275409573f6b9d129aec40f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/353.mp3",
      "sha256": "9d84ec4339422c7e7fa95fd0e6957b75b1a44bd3de961445e90be0b9ca509672"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/354.mp3",
      "sha256": "29c69e1661008240ad1a9fbe040fbcc8bdb34771762b46277ea976a99eca3d88"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/355.mp3",
      "sha256": "0eca2d062e9d7a30a78de23b055bae0fd932492f57d66ee68ba60d81a117fe3c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/356.mp3",
      "sha256": "4f906a23c3e6f09e8725b02373c765c02916e0874ab9d00b4987f27a0a2bf3e2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/357.mp3",
      "sha256": "d0efbe5c0d15aae91b919c196a7c5834ff0bdb827b976be81ad9d0ada83c97d6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/358.mp3",
      "sha256": "7804b7e436480fb2261d8cc1707429ad515164bb4dc4f5ed8cb95d468952ba62"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/359.mp3",
      "sha256": "20b2ba85d5117030567cf957114db203310645a60a9643d0816e9d59924e35ac"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/36.mp3",
      "sha256": "3fbc2b8f16512697cbaea9c200f3ca5c49282861532e9c745ad0d72ec7120571"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/360.mp3",
      "sha256": "ec7661283ba5d0840f2b7b9d263f688abeeb73d53d9599d5f766421f4459391b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/361.mp3",
      "sha256": "e92fbf8ca82c12c5e04c425942ffa45e13affbc06a335e53e3e85ac4c45dc8b5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/362.mp3",
      "sha256": "c9b8cf54544517da37668f3d88c95fc4e2975e19877005402e385971ea6cb84f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/363.mp3",
      "sha256": "e6efb173f13f04561fb37a4d1af1d825cf20d88b9eef2b645e550771cd2ade9f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/364.mp3",
      "sha256": "0986b0ee486c7da47bfba4a7b09e0bac988ae7835fd856072338f7c34395b722"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/365.mp3",
      "sha256": "03111df3285dfe2eedba4fc57364b25fdc521a0c6dcdf44858bfdcafba88ba52"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/366.mp3",
      "sha256": "a717c21794a97c4e5f5f50339b15219026f25be89d555b35d3c615c285bc2499"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/367.mp3",
      "sha256": "ac1cfe5ea215d7255d49d9e5566368e2352eb19f69ef571c4b97cbb2525f264a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/368.mp3",
      "sha256": "364717f2756ea7648e7182cfb303190a398fbd247a142912e5790e3d73c499c3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/369.mp3",
      "sha256": "14f77846778196276eb41d054488347f25103092e6841f592bbee9a15ff54b51"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/37.mp3",
      "sha256": "54c613a256cb82eee623cecc6245571096bb67e5d3b07d7fe77b5fbfdae8bf68"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/370.mp3",
      "sha256": "49ed9598743fece53da69abb60bb7630cdc527978c25dab8b767a8a34f15f308"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/371.mp3",
      "sha256": "5ab208fcd8a7d6c3eab466ceee996569c6a13cb7cb383f24f74dac74f354d198"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/372.mp3",
      "sha256": "b24418b4337bf81b7a560ba43d85376608301ddbfa4e8923ad2ef7e811d715b9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/373.mp3",
      "sha256": "773d39ce54b6b91c92af44222fbd60bafaaa475852cab64c6647e55ae9f6e32c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/374.mp3",
      "sha256": "41d155511c6bf588b61d6bb31dc580838613ad8f009ddc8d04e9a4259cc55b0a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/375.mp3",
      "sha256": "d7d77872d6ae7919f68f8316bc62538e361e9e08799b58d8cc47cb64a8ef56d3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/376.mp3",
      "sha256": "b4e2a9bd1ab63d25bf0680da8811ac9abcf1a29cff5fa8177a69107e85534115"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/377.mp3",
      "sha256": "1fec4f014b938762bd101ea1a9676dc243ec19f60c8b1d395c750235116996ee"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/378.mp3",
      "sha256": "97bf28df5273da27cd2ae2c99a0231f8fa355ee55116905c55e29d1d4cfc4483"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/379.mp3",
      "sha256": "14493b58781357ba817724d51f1ca550426ae5df50e959255f0cb19a8e1abe84"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/38.mp3",
      "sha256": "dac2aedfcb1539507dcf55322ee783f21a9f469bf6fc8d365757219cf23e80c2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/380.mp3",
      "sha256": "96f7629c87f5ceeb8adea6ca1d5552ce0d34830b92321d2cd3f0a53b7a55dc56"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/381.mp3",
      "sha256": "f08b8ca621809249fad87880c49f0929dc1dcba6027e066aea2b3221fceac354"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/382.mp3",
      "sha256": "8c311c1a115a1c094a34330a4d10418336047be67478dc1dc3e99aded02a523f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/383.mp3",
      "sha256": "cfadc068e7ac871b4a72ef51a77c119818454a9eb87e26b77f5dbc8459832686"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/384.mp3",
      "sha256": "34e6340a2628fa98eb030e8ca76a75212e24b3531ff3248e175cd7bb9158905c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/385.mp3",
      "sha256": "19b352e3ac6a355cb39a5b68ecbfb0fa363c9e5ebc32edc838da6b7c0d046f29"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/386.mp3",
      "sha256": "73e8c17edf7b2d29a03b90987927b6efefc1490cda7570a2c1de81e814214618"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/387.mp3",
      "sha256": "04bded93cba4acb75ec2d3f07c61c280f4c93246143a4a1025cb215a08377148"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/388.mp3",
      "sha256": "816a0bf5f8eb4634360347e9e7683abf044e2498b75c16ecf7c777e755259338"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/389.mp3",
      "sha256": "637fdc4e9acac1794f30b75ac54b021d42d4d0dbdc955262275eefe8ea83b3bf"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/39.mp3",
      "sha256": "158b3c28f552a46cc817ae99e98e09e6b4ba8e774be91a452d0ad5e23315e6b0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/390.mp3",
      "sha256": "1339774fab3e2c05715e7802e18abb594368e09a3ec575b6400b7fa078df3c58"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/391.mp3",
      "sha256": "466cf9f8ddbbcf02cb3d991dfbe0d971071f93290652ae8c5f2ec0e1d33b2be4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/392.mp3",
      "sha256": "b15f5b2a18be3828c8e084dd43c441a26dcf88cde7a809c37ea0969a89003317"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/393.mp3",
      "sha256": "097e1f10d0ae80f2c52612e244c3912867cd4f8e5b3e053da5f832302ee13104"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/394.mp3",
      "sha256": "02ee1db8e1eebbfdfe188a885dd570ee6d9b8f0e3b091c0d4189105bf8aed8a0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/395.mp3",
      "sha256": "a3ec19a329914ed0e56f59d5d0b6d03f56d00244d0761214e572ea06b8a1d9dd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/396.mp3",
      "sha256": "c17c1e168fcac5ce42d9ff5f3deca46f74e6b90be435ef6ab6faa29e1cd41a60"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/397.mp3",
      "sha256": "3e9ac5f9e8fddf38ce11dc9872e1bb2c5966a0c4a402d101cee76a07cdd4bda9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/398.mp3",
      "sha256": "18ba5345a7d06e6fb2a5eb1e88e7848f60325e3a6fde963eee677d706deac6e0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/399.mp3",
      "sha256": "69d33f53cb6017f0a9d463eb4a95f1e417be9fe29ad5f3478e783056cd8942fa"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/40.mp3",
      "sha256": "11fa1949c26c06f211f94d98cf4a3c312a8219bce22a95a32bb661d6ce94ffc0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/400.mp3",
      "sha256": "9666226dd8f0d73342577277f28542565961ed6280e652ef16b87b5fe5f7e7b1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/401.mp3",
      "sha256": "40df5199d703f76381d3fcb3dfb163aae87dacbe38436e5a99cbd535ddb4d7be"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/402.mp3",
      "sha256": "b0fc4f4a3d1c77075f02ffa7581ce29c70809fc8561552f92ea2ebfcfdc3d4f0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/403.mp3",
      "sha256": "ded6dc2219973b24bd9338693afbd5a4909c7b73e38d4e66d949acaede7ae323"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/404.mp3",
      "sha256": "eb3f7bcfe280c511ba8ece3c7000c002e344e4fe4388ab4461a22fb5c16a9cf2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/405.mp3",
      "sha256": "d2cabee5dcdf64a36807a3727b843bb7c3b07c45830e30758a715e1455cb0e8e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/406.mp3",
      "sha256": "7a2ae58c5c3bb85fb7f2289ef4841c54ec7339145fa3abc68db1bcf714e3a773"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/407.mp3",
      "sha256": "7da08e2b61cc69ff232803e4d95e9bc8343720e4cbad261df888929c6fbe6c73"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/408.mp3",
      "sha256": "47e7bb1638f3f45f9199b510a671b2c623f40e531753e59db7f81dcaa427dd43"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/409.mp3",
      "sha256": "429b978db6f68c6732431dd9c1526774ed76595b3488dae3f079988d8aace787"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/41.mp3",
      "sha256": "61c61f8f5d41ea6057bffbac3b07fba4be3b73bc282100536e3eed369636879c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/410.mp3",
      "sha256": "b3c2abd0287d8d6d17cbe8bbb7a1e89361b960f7223b4bf9a9ea5a5ac343f29d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/411.mp3",
      "sha256": "00e638d0d491010f0830f97770cbbac328354085f7aacabd4032ef046bb0bf40"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/412.mp3",
      "sha256": "412a382b6a2679e5139e8d184f5627fff7fecd1e2801b1cb68ec9ab9eb1c0662"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/413.mp3",
      "sha256": "ee7a7156dd84c83c9b3b85a3a14a54721f97a0b2696e71f63687589c2bd39d8d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/414.mp3",
      "sha256": "ce46fddcdee1301cd3555d5b9cc705690655548e4156f46c5bc464d8d3b7f8c9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/415.mp3",
      "sha256": "8d4eddbc3d1fdfe25a7024d99388e8afc17c6f57d5cdbb8c65f9958f85d83ac8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/416.mp3",
      "sha256": "6d46ad1cd98b53cb5d65a0bdaea26fa6e3ee2d74889d384b281c682005dd7d87"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/417.mp3",
      "sha256": "7624a947d2505a9dd3945ad29359cdbf4f336e1fc4542649bf8c7fdf606501fd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/418.mp3",
      "sha256": "58370dd3b8c90c68830064bb3e31de988ca47ccb294d8da6a61c840c6bbef859"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/419.mp3",
      "sha256": "91112440b5520bf3379129bad9181de661fc3286e9b7a77c03fc296021a92996"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/42.mp3",
      "sha256": "fa8fcb98af12c4c82252268dc2291ab2467a8fab2a03a2f9930a11cbb80ffd24"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/420.mp3",
      "sha256": "d814b0fa5d49fea39e50bae702c00b1454c875dba2cf36d37b72d08a0bd0d146"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/421.mp3",
      "sha256": "1e8352ca235410e17db6b59a13d845fe3f91972d8c5976ea0ca29edd0a67d4b1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/422.mp3",
      "sha256": "45269f8e40f1dec885f5faf1d7f26de0ff191f43aa540b7406515e6598d9d0e6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/423.mp3",
      "sha256": "69588bbfb1079e6645b0d0fa5bfa7d7c6876faa17f7dc6db7ec19f64372d4235"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/424.mp3",
      "sha256": "dd24fee1ae254801cef4c16c908e6b4ebbcdbd904ce56adb7a6c6c62544779ab"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/425.mp3",
      "sha256": "bee14d6bab2cec0ac72512c21b9657a2c8ee1238de9a6a61f67337a7f0ff22ac"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/426.mp3",
      "sha256": "9e20a6639997d1ec5d149c83bbf9f99619a4689caa63e2df4ca6c18d8098979b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/427.mp3",
      "sha256": "74bd8122f5c25c0bfc05f44bc6ba5a662a164f11a8efd883aad6e384348e3373"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/428.mp3",
      "sha256": "d57cc08b5509aaabe955c6cfb90674f78635780bd77adcf037397888936ce91d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/429.mp3",
      "sha256": "d3b85bbcc756435106c7ae3a59970e0bfb88cbc6cf19deb577f0512408a11019"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/43.mp3",
      "sha256": "367d3d47ab4a10d7fbc76cfbb28f947644250e560913c09d96eb260427e9f8dd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/430.mp3",
      "sha256": "626075b1db968401667393cea9634a6749a0d8c4b28ef258b9bdc0466919d1fa"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/431.mp3",
      "sha256": "70f9931abff48de22c900a3f230e478d8445f4ff8853c5442aa1a6817a0de8ef"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/432.mp3",
      "sha256": "13513564c279da4728a8445b310094aec490dbac1788b2de92056115939d30c0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/433.mp3",
      "sha256": "06937ee777ddf61d534f52684f640cfaaecf46acce403df369731bdeaeb36bc7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/434.mp3",
      "sha256": "ae7206fe0eb1eaceb713c1c6452f5c4de72e5bdf0b221882746adb98070757c9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/435.mp3",
      "sha256": "12aa9ffe9813b3242ad3725a3041f1f305558f85bdf75ce5f39b09511eeb8ac6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/436.mp3",
      "sha256": "8ef90e4eddb2c779f2ffbee858a40de20a64715cdd140cc201ad199e3ac39ecb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/437.mp3",
      "sha256": "ac88beb2a893bafa4ccf95af4e188851c9b40d1d6e606a6eb051610266ba5239"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/438.mp3",
      "sha256": "11138735b0fb25603a8a86c5179a5f8d362b2ae46ee6636342ff79e6bb3a554f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/439.mp3",
      "sha256": "593551a3974734453495dc471f0f12c83e2422338e46959f61e200aa6a14e127"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/44.mp3",
      "sha256": "ebcc5ed85fdd072977fe0180e52483beaf6d724eb40ef232378b152d7791a76b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/440.mp3",
      "sha256": "eaba3e9264833b2f3525dcadd2e9a752716ea990584cdce69b20339415f4e3b2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/441.mp3",
      "sha256": "62cf8349156f3ded29871d7ebe68bc1dfc692646d132a7a1812cc1dc2dcd7e09"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/442.mp3",
      "sha256": "c1a8b2fc099bd46f00b45e9f11a4795153d5d4f44151f3df8d20ba404a8ba5fc"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/443.mp3",
      "sha256": "00f1b03302070d53928eadd84662c90b2ad1689b8c8240f26e7d4977388dc74b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/444.mp3",
      "sha256": "e0aac09f173cbb1bff831bcdbc4faf5304241b7d7170b6f9f3029e0c3669d3e1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/445.mp3",
      "sha256": "74e54ce761f49b83cf1aa8bdeebaa6fdaba6abd5348d7f6bbe41951cc8f2b5eb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/446.mp3",
      "sha256": "b6b95e8455a2897baf640b154c75d36f7bb9ba02e1d9d27bcf3e083833f12314"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/447.mp3",
      "sha256": "2bed1275ab95138d434fa6f02f83ce87c2b5076d30b06d84a0bda3a468ed04a9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/448.mp3",
      "sha256": "05041e7b8ccc4d64b04834d0557d1bd6e64a7ce17226d3601ad2c90331971e17"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/449.mp3",
      "sha256": "e850c3d35e5584b6a57bd2fa9c85ade6bb5717a4ca964f98d45a436ea000fd71"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/45.mp3",
      "sha256": "92df43ca45c8fd93929deda12feb0e73b695c1ab8a04c2c5fa92076b8150a93f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/450.mp3",
      "sha256": "db5c2020f1e53f116eb61a7d0b26b62c212c80c063bc683942f60244a83bd16f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/451.mp3",
      "sha256": "36453addaba612318dd61b70fcd43b45b6168792738ff1611a4f38e4664df1c1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/452.mp3",
      "sha256": "57394e0d88d56a34f474e0814e6945e5aa5098c59767f3e776d851d31d75ab9d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/453.mp3",
      "sha256": "354239bb70875f72cf5444eb674ce40b8b2242c94e79fc60423865b755506147"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/454.mp3",
      "sha256": "46b825518c9ffbbb44fed04dac6719f775c2d704476bc59d73e434522266167b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/455.mp3",
      "sha256": "765fbfa58e483dd78852fa8000c21e1a8d639ff6fb5ffc0f3787344bb5b035a1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/456.mp3",
      "sha256": "cbb98f5de9f17fc122d96da4385f1b29791d1bca6016950410b2fd3723720039"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/457.mp3",
      "sha256": "cb485fc675c5c411b9e1c3098e09e1b89d4f19d55b4615f711f1188f78a32e74"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/458.mp3",
      "sha256": "79b0b5512405da4f85dd7394683d6165c0b52436c960bce230b7cacbd76b8aa2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/459.mp3",
      "sha256": "59bb59dad36068c64babe7344d1c8258cbfbd6d48be8d86ea38044f48a5b1b23"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/46.mp3",
      "sha256": "550912ab8a45ff163bb03452f3925ffcefddcefcf402ac11ee19fbeac87a5ffe"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/460.mp3",
      "sha256": "066d950a2d023a1759fb379f70106c144efd2d549abe987bafea9a735844bcc3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/461.mp3",
      "sha256": "3590c83e5a125cec9a7989bc04cd37ed0ae90279759ffe859279c62085388b99"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/462.mp3",
      "sha256": "3678f4d42b62b5dd8e752c916397f856fd9bf9ef897ad6b5dae266c0bb4c8852"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/463.mp3",
      "sha256": "ab70df6b924c377368666c82323fc40b15cb3fa4e3522dd26c264c8397c66f92"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/464.mp3",
      "sha256": "c9e244823c05aec2816377ac02685d6921ab9d27c8acd6ccbab4ba9afd3c2a2d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/465.mp3",
      "sha256": "b3eaf091e7158cba0680dfd7725b5fa255d63e2495496c458fa6e7e64cc42984"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/466.mp3",
      "sha256": "6e07a0f9a340b1140a09ae17f00593c01ec396bbe7c6ddb6f3d1d111f7b474f6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/467.mp3",
      "sha256": "ffe2387944fc939b59dd356a22bd0b85649bec08e43b94073954390b974f1f09"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/468.mp3",
      "sha256": "40b48499a86be3ce3818a1a912eea16644f92c7b6f177f96aec34aa6ec6c28b8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/469.mp3",
      "sha256": "aad0a12298c85231e8bd036c22b576e07ab4cbe63bdf15662eea4d24ceb4e193"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/47.mp3",
      "sha256": "18e87d7d0b7578bad5035deecec30e837591d240eba5467e658c6a5c69c11fbc"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/470.mp3",
      "sha256": "20a590c172c062054a0b51e6fa90e71b42c4c73bff12eee12771f77e969f6701"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/471.mp3",
      "sha256": "9aba8bb6f14aa240bbb8c74b240fed853941c0d21e912d410b38f222647f4651"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/472.mp3",
      "sha256": "f51d72b5404f1af11fe1a867c7cf39e776a754719e94e5174a9388227f2d87e8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/473.mp3",
      "sha256": "1d2f446945bbe961e519edb21a5b89173267a6b4567afa6ff89fd4c440dbc68c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/474.mp3",
      "sha256": "cbae987d589d3a9632a5d67d97ac291494215360da00b13705348e3ca9e3b99f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/475.mp3",
      "sha256": "e5cb34a0654c4336eec3915e90e4141dc2f517074f3995b72b9cc8929f6cc3d4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/476.mp3",
      "sha256": "7206382552b0f379200a6d93a44670793d86f3f3d3f877d22bf1095705ec87ae"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/477.mp3",
      "sha256": "0f90d8db4a8d8394044447f429234242c82195c4bbb797b535e42bf874d8131f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/478.mp3",
      "sha256": "7a2a8eb92b0bdb3adf528bfae3dfbb7b71baf5945ae26d905fcf9f1553a95b5d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/479.mp3",
      "sha256": "f3342c5706537f1c91fb727c62b166fd62eb34b4107ea393c3307abd12006366"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/48.mp3",
      "sha256": "412b1592b0a617d326ef28728a5487b6df2e59bb26cd2b1f8f8508606dc78b37"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/480.mp3",
      "sha256": "7e03a82228eb5cc92a70c45b471d5487b3c3cf605b0167ab8b85f73d9d92d332"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/481.mp3",
      "sha256": "9e17edf4504d3eefaa57340aa1b773224383ebe1e02c362c7ef9d3f65da7e636"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/482.mp3",
      "sha256": "813913ab8e6f7b9e66c66a85ec9e22b0c9f3912b911ad5560ed3fa862220aea4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/483.mp3",
      "sha256": "1f0e25b63a7982d282d848d3097d2b83ce2900cab2342dd8cb8968c34715093d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/484.mp3",
      "sha256": "bdb54d9c9ec438f11784af16cdc7a17d86b38f1b4894e4d69b401bbb6287c2c2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/485.mp3",
      "sha256": "83e1709980bdd1163e7133820bb4714d171404d5cc90d3898f55293a7c697f42"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/486.mp3",
      "sha256": "c4c05502f95009ed75ba5b50e73f8764e8db986f11cd90ec117f1ed23a14607c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/487.mp3",
      "sha256": "f32830de0770b92ec709247c909824dcdb1e2777c59931e3016109a46f825c83"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/488.mp3",
      "sha256": "0aeabf37cd57a0433f6e93ee306ba4c03cb513ab8f53e53fd66d91313bb9a78a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/489.mp3",
      "sha256": "516c7b28d29f1f9b36a6bad8b57814b69bcf07302311db6a2860f0ef87968bd9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/49.mp3",
      "sha256": "3d2b3294f9a1b3500e8a7ca2b2567ed5ca2cee63986b32506a3daed3911d4eb5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/490.mp3",
      "sha256": "126718d6ca05070c129c96209178f5230f3a7df282ae7fe0cf0ce716dd573aa7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/491.mp3",
      "sha256": "165496ec414f96f0b69c94ef9458cccca335a911444d84b4b931f6afdf917d88"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/492.mp3",
      "sha256": "03640c08b00236a468994730d009bf575c1251d37c303d75abbe70d7c27bbad4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/493.mp3",
      "sha256": "f7fc212ceb56b59194659742c07108a7f9cb0aad83835b3a0b2aeb7824ec4eda"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/494.mp3",
      "sha256": "8f0f0ad091c8049b439ee24b66ec7ea5f6f231ca87614882ac388e4a7fe8c0b2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/495.mp3",
      "sha256": "f7fc254090ff14d5c552019aff76410719a58910563ba35ac3ff14dc75eafc73"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/496.mp3",
      "sha256": "be2dcdea4ac82eb51578ad253f694f1880c1a1b0e84f08a4c340159b15b95932"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/497.mp3",
      "sha256": "b540aabef6b6ca7b35dde5b3e1bdb7df3c91b2339474255bc862c042cd424d07"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/498.mp3",
      "sha256": "a7f71b17fda71ce6e878d9474e343ee8ecb78d898ab166548f9891813ef7e4fd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/499.mp3",
      "sha256": "fa539d986f7c4214719193a68fa6708a8f72716d7578ba3fcc000276c6494d79"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/50.mp3",
      "sha256": "185af319d3ad6c54a8d370e9e3d4395b2bf4aacca561fd13a92f0de5f082f6fc"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/500.mp3",
      "sha256": "ad1a5a70a8c7d24c3f78a29cea3b183acbcb104323ae058205339476ad138e54"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/501.mp3",
      "sha256": "3b17f2ad3896de6198cf0ca1dd773cf7be2a916a35e5f57099b1f70a2ccfd32f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/502.mp3",
      "sha256": "9a0101be674136a96ae54dc82415fb38314672a2e2bd3ffc2e512038f65a0749"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/503.mp3",
      "sha256": "58e6887aa3d73d2d7e090e4f84033d13f9ca1a91d384031e484cefd61170aa41"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/504.mp3",
      "sha256": "be121974d1600096ec815f984ef00bece7e7656abcafe8071eaf35d1f9c60e4e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/505.mp3",
      "sha256": "4c881c57c9511ff03bf977ab4e561a8dd24031e468a420a1fe4c66bb4946138b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/506.mp3",
      "sha256": "d3faf6a2435503570a36c05841f86714845addcdc0860bcb8823fed660279a79"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/507.mp3",
      "sha256": "7ca91496fb3fa0f0f869ddd8f1d5792e6779f8f1ddfa7aa6fc0ec87aa92cc9f2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/508.mp3",
      "sha256": "39f7b0c5136a954ffc7f4bbe1ac8fbae91c7fdd8d08fa5b4c5a1601519a3cde3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/509.mp3",
      "sha256": "c0a6a57a43dbd8ba0a47fa6f75fbfdd5a08a08b44f2246929e94b82af3e61e34"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/51.mp3",
      "sha256": "82f9a4b3109ebc5fb1bfd7809203cda112f2a2372cedf5f492b8193738791693"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/510.mp3",
      "sha256": "05550884b8726eab85ce97af2e9f9ae7ae2b82125e80decd8d2a2609098a2d3e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/511.mp3",
      "sha256": "140f2e07075a62a6f76164801feadbd4dafe8fe88eed4e941a515ec15c25828d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/512.mp3",
      "sha256": "b68b4bc0b7c8fb22fad934630fecce073b5648a61189d3859adfd82d6515c553"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/513.mp3",
      "sha256": "7e3352a5ad9cd87f2dbafebc2efbe9e77e9bf37053c6a8806785eb2a80ac88d4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/514.mp3",
      "sha256": "7dc1488a93d88b5964e0204e0fb3da1d1546b8b077f91b5c8ca1d991daa06fa4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/515.mp3",
      "sha256": "b3d21a69929898feca0770749c3b067ab1ea31c6f206368ddf28a9cbcffaa29d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/516.mp3",
      "sha256": "e6e213ce79e7881572a6a22fe9f8d275222543fa94679a298b31fe651415fdf4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/517.mp3",
      "sha256": "b05fabde00d067dee4105d092cf60ea75fd9dbcbcbc5fa0f675e548482166dc2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/518.mp3",
      "sha256": "f0919f0c56941284d377769e33c60e4adef3c8a96eb0b50edf2efd0b63fa9160"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/519.mp3",
      "sha256": "9aee1ed170e1fdd4017964720cf39bdadf27147a7eb0da44a0e1d3e1b95cef1b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/52.mp3",
      "sha256": "3fa0d4e42a78b568d7fee34aa9098f82ead373ea05e2a5d79a6233023315a655"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/520.mp3",
      "sha256": "2d7096af40c59bed52a989e43cfe5ce931cc07ca7cb13f965b34eba10e7a0ed8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/521.mp3",
      "sha256": "94cd08169f41eea316fa221712ba7bda79259952d4508f19f4d76da88b2ceb9e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/522.mp3",
      "sha256": "c558fa5525abf5027ce6ae63f257f18c644a7e9df53905494c58b9a936b7c0e6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/523.mp3",
      "sha256": "4abc207f89bae733989caa871af9ca9d2b199d5ab8a45a2cf1c4b1d14f9a75c2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/524.mp3",
      "sha256": "0fb666368fa41c2264cb1def2fc2f80f3dd3163cf84596b75d564aa4752a3fad"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/525.mp3",
      "sha256": "f5ce87fdcf59a8889ba08f8a4e0a83bbff01112d015123f83a073b0abdca11b9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/526.mp3",
      "sha256": "b6fc0e0e83f23ac085f3e04766bc8cbc7732278bdb7de935a7010c2992f87f7e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/527.mp3",
      "sha256": "f809405c7a88e59e8558cc301c4d94099ceff868a8dc77be63eaf4eabaebce56"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/528.mp3",
      "sha256": "0200ef8c09399ec5e555c9e5fabcbba2220f4764f0f4ad16f7deb91ef99b9fd7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/529.mp3",
      "sha256": "cb71dc4b93a2d5bc4f2cb4a2abf8507cf2adbf0937933df89a5829e85d36be56"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/53.mp3",
      "sha256": "4dbfb255de515720b4ca275cab1d863cdc71bfb3fdd329c51378e65c0f49ff99"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/530.mp3",
      "sha256": "b65e95109848fab1f26cafb42c63365e45bbdcc4249797fef74e1752536897ce"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/531.mp3",
      "sha256": "5abe6db4c1f8c8bd60e835a4b6b035344f54956b4ba76f48a78fed46fe46f96a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/532.mp3",
      "sha256": "1e87199a37091702ef56ed0d26c6bc3279c887d60305385bf422f2314fdf2719"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/533.mp3",
      "sha256": "75e6b53902a23576dcf4d921a30b1d9f43a71d6a3f7aa08453cb844ff9ae5448"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/534.mp3",
      "sha256": "bdc907305fca9ddc688461e9b0742ff04acc7e4a4d26da4cd56d9b0ca2cd87db"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/535.mp3",
      "sha256": "582a6311ed118675afe75e35d8fc3eab90dde88fb00a09800bfda657c1300e72"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/536.mp3",
      "sha256": "bc57471acd54f23b6579775006a102b188b1b3657cd85090bd35d9904e376384"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/537.mp3",
      "sha256": "264000729126ff7e3929f11772f93c4f70a58aaf46f148d7a914b828cfc49815"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/538.mp3",
      "sha256": "b707051ac9a73946039ac26a0a86bf9487cab3b894a4bd8af65ed19a735e5a11"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/539.mp3",
      "sha256": "99703506200b64a20084eb9462ff608a895333be0f876202e9292a37a531ff41"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/54.mp3",
      "sha256": "cb4b47613e6f604143e28ca3884ee1436a7a3ba72e30a9e0d1a9f5616753f9dd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/540.mp3",
      "sha256": "14e063c14eb241703a22534170b6d225ed5d5512da5a5b0519d9a0ecbaaea0dc"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/541.mp3",
      "sha256": "b88b07fe4fcedc237b42952cb20591d8ac47d5b23ef259edb2397b19883bb2cc"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/542.mp3",
      "sha256": "157bb15b28fdc48fa398ae07485aff937c7ff96238e04f56dfcc35cd1e0130fd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/543.mp3",
      "sha256": "e5bb67cb6a324ebfc442fa90a2683960e4e3a28425e8e3bf14afd6a0efccbe19"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/544.mp3",
      "sha256": "716399a0ef9d1cd9ca73979aa12e584ce6d1d91b87eb3003cbd2c0f50593b9db"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/545.mp3",
      "sha256": "1fa5dff02c98c7b90af4ba41dbd03b7980b3373fee4c04c97c86433af317f876"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/546.mp3",
      "sha256": "5dd5c57dcdf4267154c5f24552689ea5888134582a15a1610bbe6592fde681e5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/547.mp3",
      "sha256": "cbb1e1aa1cf5b18758b28d7fed5f48c8a120ca357afcecfa80cddb1bf72727e4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/548.mp3",
      "sha256": "bb3d3dec5b85f5ffbba44868c6e99a2df38b75cbcce5a8752c69d6d7582d7580"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/549.mp3",
      "sha256": "b40d9ebd33501e2a4a835baa0f5ba00eaa538dc350d5c8fd387fc883bb0ef5b0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/55.mp3",
      "sha256": "d3e8ca13c66aaca69ed98e0a2d5d64688d2632a36293bd0f9480364c80ba9ade"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/550.mp3",
      "sha256": "c5e54d9669f05d5592bea5d0409ebdeafe6c020053cd40fe403fe607313f80e0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/551.mp3",
      "sha256": "c0f71234658360f164c85b3420645d98806d260374542305f5482c67ed8a065c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/552.mp3",
      "sha256": "9b34e1614fc391e3538b3c73bbcc89c860435da9a950f9360cd497d13bd4ae3c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/553.mp3",
      "sha256": "5f2e8bcc652de717fe4e8b6c1292e6f0f0352393c460a9af4f76520683dda006"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/554.mp3",
      "sha256": "c4703339df741f414ed889916ac48d89ab763b10e91d3798f830cdc0fb49623f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/555.mp3",
      "sha256": "91639c4f1a1aa84acbc3c5f3b15f69f8060e9fcdc3f31d13be473ef059b22ea9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/556.mp3",
      "sha256": "8c4855085c49698cdd9470e079ceae434a03ec4c4b6f2010f90a769156ee9e6e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/557.mp3",
      "sha256": "a810161b6b9e2ff0f48fe66f8d5fdfe21b5cede9b6b9d625d9f1f1be59ba9a63"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/558.mp3",
      "sha256": "979d47f54727cfc37ef60e54d6573600d7498efc48ca95781c2b191080eba089"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/559.mp3",
      "sha256": "65790f15a6a03130ca723560f881ae6cf1c32347490c60be0d4e3cfdc019b0b3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/56.mp3",
      "sha256": "15131d410fb05d5cf4bed22bebc5d84170fb32c46d5d17f27ef2a04c37079bc6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/560.mp3",
      "sha256": "80a628f46f1ffcf62d2dddd79e9bb43040c1671e1cdfe0677e3f8e63a20a23b5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/561.mp3",
      "sha256": "46f4c2c20a16e0a99e3ce640c9ed7f32c3100e6d1522d2ddd190cb984306544b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/562.mp3",
      "sha256": "a471e57b2416d625dcc9234932681fa485d93ddf4e22add6c0ed742126a61ff4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/563.mp3",
      "sha256": "6246b677cbf0868a8147b308cc4e4dbc869e2cc59a96e3b6edc59425d80a0de6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/564.mp3",
      "sha256": "490f456c103708e7ae5f6f3699143e758e5876c4bef11709f21efa19b1bb15d6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/565.mp3",
      "sha256": "0cd0779aa1ce6b14dbe4c780783e8ffc5601c3bfbccc56e32233f1017e855909"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/566.mp3",
      "sha256": "88b2f4e14030b6203a953d8473718829000a882ffdba1deff739ac1c6348e170"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/567.mp3",
      "sha256": "0cf15e51a2477420998827f46cc1c1c261d2f0361cc1a141c78cd5acbf33bd3a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/568.mp3",
      "sha256": "f0c5f6c2c0c705346238aac719858579a60f1eda957feefe32e7f0d2e8961ae7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/569.mp3",
      "sha256": "95cdd17185b44fdfdf7bdb8f487d63f37b8eae90e5f1656b4ef70eadf9b340a5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/57.mp3",
      "sha256": "3745b8f1237d298ad122007e68a356ce6af2d8741815075919e9f93ba745c7a5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/570.mp3",
      "sha256": "64b3f9677d68e5eae0fe92ef807e536aba40dd5e76b1de904301fe5cb725259e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/571.mp3",
      "sha256": "66bd482c1f2ccde9667f4e8dda1aec428b9f22caf66d71c7487342755a763f8a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/572.mp3",
      "sha256": "9cc6244c75fe7092448ca6adf26b1b5536140f22bfd658f72b06da7ee916d422"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/573.mp3",
      "sha256": "73b905e35938da561270b1eb6d0d77383d6e7e7ac67500fd836b9a4bde30fefb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/574.mp3",
      "sha256": "c3c64c02fab3be60a05d75c7717e51792e1dec10f77a3ff72bd5de03df47c934"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/575.mp3",
      "sha256": "42b1402177be5d3d0a188122263fa621ef4b0d6e824b74cc60890a967ed031d6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/576.mp3",
      "sha256": "fdaa27ddcf5b6b7413db1ed6aa7d92a52b081f8798b399ffe26426f76d194e52"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/577.mp3",
      "sha256": "a3b071823d85c2dd73c0e52ba71d89a5dc93882947dc83418d3fa15d25c6a03a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/578.mp3",
      "sha256": "f80852002dbaf7c6654e5563fcfea07bbb5a883b8f12326d7c87a54393d99c7c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/579.mp3",
      "sha256": "353d09e6c9c5c3499a3bed27607ac4724be495e531ad501cd749520898ee7c57"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/58.mp3",
      "sha256": "bc4d7dde6d83077496725e8d8f05d736b1eebac69ef1e773fb014e36b3e91dba"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/580.mp3",
      "sha256": "b5f0e0e05d07a8431b04899b750a5829bddce9de025cfbc4435f36a66c81d24b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/581.mp3",
      "sha256": "27fcbec525d953ca3a9e217da29ff41b607eab4d63afa6a2a536dff2bd21fc9d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/582.mp3",
      "sha256": "b55f628e2efb0d2734085246e16b754c91e1145782b9abfee78f5e99256b51b7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/583.mp3",
      "sha256": "16aa36f5b23e356c1fd1e78ecd088838d89ffcb4e7c2abe60ccd6bf2b354c455"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/584.mp3",
      "sha256": "d9576916f46bb3a4e5cb00c487abe3e5f8e9ed17552cf3574ce7c97a54300cf1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/585.mp3",
      "sha256": "09690ba862bf39d36f0e101bb7e92028549b61c40e11717b06fd84ca8e57cdb6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/586.mp3",
      "sha256": "122a96ea79759f8be5feef21bab91cfa27a929c7f852aa386a225f2154b6988b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/587.mp3",
      "sha256": "797a3c232ed5cbbfa547378795b1d8f887ab9016ada4371f2e83f84d45dc59f5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/588.mp3",
      "sha256": "224601f7153fd53a461be80b470cd93005b821c397bb50b1f220e139da030150"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/589.mp3",
      "sha256": "6baf5317950f46737a7043943b9d7f6a2681c97340f281161327d2b001765d7c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/59.mp3",
      "sha256": "7ceaf8584e478429dfda51b44db2646593f52ab0e6839059f511e76e7a9407f5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/590.mp3",
      "sha256": "6bbd52c112347ae3353e69ea73be90ee2faccaff081b7d45304049900c972a72"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/591.mp3",
      "sha256": "d913256ee58cb5b4cd25e2bc40d6376b9903232c93ae93d696614a05ec219b89"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/592.mp3",
      "sha256": "e44fd72dff8b68661f38bddfffafc54a25ab97b7e9fea83e4b65da14b73c1dce"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/593.mp3",
      "sha256": "d4d4ad5ac1368d82e56226c1825bbb5da9e6faee4c58a5255e2e85975df5d54b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/594.mp3",
      "sha256": "51e55a305ebb110d6527c7074be7ced810dcb5c598e26749343e6a551ff07b4c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/595.mp3",
      "sha256": "2b15515ff371e029a04cc9fd95d224a6b69633ce439adf3b7fcc80dcc66763bb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/596.mp3",
      "sha256": "90bf3811d2b0ebc57f98683f82bd2dc0fd24cf0d10d72debd3911b088ceb1d37"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/597.mp3",
      "sha256": "cd5108ff9d7ab4a3bdf84cd34e960d3dc55e7d5a1ec1e12f0b59958c2bea7005"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/598.mp3",
      "sha256": "90b6afba1e3bd82ffeee30b0f3bfe9468bc35589b7b10e9e1099826b6184d7d7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/599.mp3",
      "sha256": "151ad71a11b3476760eb6b943a116710e95093b9d5fd9a259d97c3b596399aec"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/60.mp3",
      "sha256": "33ca61aa73e546bb6b13c12c0835b27ee88a44e68c33184050ce678510bc6a00"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/600.mp3",
      "sha256": "9b077e2775b655ccd6cbefd158135f1e465e025d8770797a23be2f5af70b5fbc"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/601.mp3",
      "sha256": "b15e70ea540a3bfcc26a1b3e9a354a184b5a9a96b9c5978e2f1a17b4301d86f4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/602.mp3",
      "sha256": "a0db48f8a02a7e1456d109123c009188c1decbbe30be97cf02498a109c8eb28c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/603.mp3",
      "sha256": "b8f043dc5ac5cb6d7b4b36fd1a33a81dafea1d30b7a7aabddc69f2de3b546078"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/604.mp3",
      "sha256": "715b43abe48eef3a6e08e4a9affd81ee667eaf2bfa1c17a3c6575cf8c7052f4f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/605.mp3",
      "sha256": "fc67ff84ae55f343b9d256e541cf50fd6fd82ec5d1aee72e2d7f62391f3e1fc3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/606.mp3",
      "sha256": "966da9bb795329efe16e8fe7a3780a7c45d6acffd40c7b691bc6e32e6d3d7bb5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/607.mp3",
      "sha256": "658b983dc0333fb1c7b71b515766aac4c1104b36f17c5b6147dd4b350757f40e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/608.mp3",
      "sha256": "45edcef09f170a294ff55ec9ea941e0a4a333ddb7572d55cc7bfaf322f8cdde6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/609.mp3",
      "sha256": "4f6fdd1ba650a28e47c8d110faef966b5b9bff795cb5a237b8b7621a787d73de"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/61.mp3",
      "sha256": "b9873f07bbaaedc3e3c2738df8983577ac522445beecbdf2c2317d830909454b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/610.mp3",
      "sha256": "13d263100e8500aa07c426b4c4350ae0f1b1f36a1871b90b2c5c8001bf6c3b76"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/611.mp3",
      "sha256": "792997cefdcd48b016d5b6015394a90412ea3e77cac89b3f0845e13d7ec1733c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/612.mp3",
      "sha256": "386260bf3c1790372253dda7a5e435fce23fdf496ede44ce1e849616dc957bc2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/613.mp3",
      "sha256": "98ecca07955fb7a86c14ec1647bdc2566f5492216ab3d3e1a18ac6be9d4ca61f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/614.mp3",
      "sha256": "e156e6beebe9a77388c7288c43add7cdf8106a51e283343d35853648199fb832"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/615.mp3",
      "sha256": "f686973b661ceafc81e934ab7fbbd2f2ad87b80a91c06e84dd547f9af438f058"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/616.mp3",
      "sha256": "8e0134091c141b6371974c0a8b71b9d8768a5cf10dc817f4a14a963f50bbb73a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/617.mp3",
      "sha256": "2aeacf0791e60535fca0560f3060e9d72db0837341012e0a6ace6699eec2d3e8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/618.mp3",
      "sha256": "7699f788c7db3b4594c3cafce3ad366b27dfc32e7bc12faf050841c133be3dc5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/619.mp3",
      "sha256": "828632ea96261be43ccd0b1e2d314d340c8feda95d0f5aadf4368788c7e02bf4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/62.mp3",
      "sha256": "ebf5a749c88685ba3c29e75879227d0dfd6539be04f773628ca382f74497be23"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/620.mp3",
      "sha256": "ed6a554c7ec9f53958d77b59d7b8061f8494e8f2c7d40596306b8884ed8ce7b6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/621.mp3",
      "sha256": "a905f39b4cdab2f61987ea176d7a3df7bef3c8f066e4a702d921fe4d40645f19"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/622.mp3",
      "sha256": "9dc071cc9896b87cbf412998c10677788c369875701ad72c5a41459e88531c19"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/623.mp3",
      "sha256": "531163dc9fb6c730e4348beda8c924f57ab12b0d58fe1fcc3c77af2b3dcb89fe"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/624.mp3",
      "sha256": "4b44cdd12b559126ed3e18d30e1c2eb91250fcfd6bc1acf8542fd85c4137bf19"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/625.mp3",
      "sha256": "27126b04c158a28d2392842baaa8f2c415569c8b8aa9865ed6a3ec13b42bbcc2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/626.mp3",
      "sha256": "28eaf5c25a81e2be6a111edec518f9eebfa1cca356bfc2e61d3703a499a4ccd0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/627.mp3",
      "sha256": "25ac9dda3eec226f826dcc344843871368d1025754c462589e246609a8fd6a7f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/628.mp3",
      "sha256": "567c47dc802b7f719bad88f8d7acaa5871687fc6bdb01a8162a02c8bddc0fe85"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/629.mp3",
      "sha256": "c136f59fc82c0e94ef3f40bc8922a79c7cccbd114efc54141758e39f41c62aef"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/63.mp3",
      "sha256": "bac13945fbe6db131fc170de6651c5470680a8326645f5ff76651b1e7ccdeed6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/630.mp3",
      "sha256": "fa61c493beccf4e90f0e981d3f88cd7092a83f6011a5fd1fb1c9ad1b355b35b0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/631.mp3",
      "sha256": "c77aa2a5a5bb665e0e590e4bc603de780c03945bbb3a8fe8ed7ae14c7dd3704f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/632.mp3",
      "sha256": "915c3885479fb2955dffdd8ab9377364c8f34e6cf4c99c5b640112fcaff9b03e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/633.mp3",
      "sha256": "daf3f74a2db297d884bebaf0b9a7a33a8a9fa6870bd3e16de2f0799c2c979eac"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/634.mp3",
      "sha256": "93815508cf0ae973ec1cb020792c51fcd7e60bddfaf60d14296da0cedc87f825"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/635.mp3",
      "sha256": "3186133315c43f46a3291299c1f3014cd5d6fa852cda311668099781c078b3c8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/636.mp3",
      "sha256": "67b78503091ee93b1e80b8fad51b1293ca5e2bda6825a36568201cf1867ca515"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/637.mp3",
      "sha256": "53f8b4245b961d72f5b4d4bd2f6832d3f2491f9e5158157f54e4158f9505bf7c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/638.mp3",
      "sha256": "ff64e4060ccb8528ed185619bd4f25f7278d7d0e7f3f269f00e4df45feaad04b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/639.mp3",
      "sha256": "83bd54521064edeef991f1ba14a79855f9b797436ebf606ba8454136b710f0e0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/64.mp3",
      "sha256": "a76cdfe35b5917089415c222f9999f748ca995a387ceb7aa4049af4e5eac5250"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/640.mp3",
      "sha256": "db1eb26d6b8b91650918e468b726f2a13fd714640905baa819391ac18ae8045b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/641.mp3",
      "sha256": "4887e204d002117f50069f42fb81476955a2f7d622e5bd6847bb307fbd1b19e4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/642.mp3",
      "sha256": "9f0b7982820b6fab7a4b7a9b92e738151f1b60971e4834c3b9ba54e7c8124098"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/643.mp3",
      "sha256": "d921209ae588cbaed668105d701c0de70da07ad30c33e7dfef000b77024e7a87"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/644.mp3",
      "sha256": "1eaa17f3b130053cd35776dd9bdd89d788201c7d799682ac546396a11efe50f1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/645.mp3",
      "sha256": "7c05138753fff526cb85b62ca96b270e31f01dec97c0e616329a6bf8e3ee5c29"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/646.mp3",
      "sha256": "8292453e81fd14162e8a7de85c7c9595230ce0a90cedc21598dd0d3f196e844e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/647.mp3",
      "sha256": "f465f86a0ca544bd7b6d4b08f30e3a9bd5397aba7b709e5683907effea49351d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/648.mp3",
      "sha256": "b4dd9ab1c95a341c343f61674257b3bfd6fb6a66526ee94d6a8d1df6cb3f0531"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/649.mp3",
      "sha256": "f088b34da28fb6136918e507a7b558851ea83eb55e89f0370be1ae5614782845"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/65.mp3",
      "sha256": "15ab275d89f074fb6a9aed53a2d7797f335544d405e5b7497f471d558747283d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/650.mp3",
      "sha256": "c4180831ac449c24e4b37d339b8c4b76fb9b2ceddf24ffef7917428385146097"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/651.mp3",
      "sha256": "57258a5b7b10eaa1d5d12dddc69db7e69d28fa10a5ba8f664abfcda68b91c59f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/652.mp3",
      "sha256": "2389bbd1b647e9284e204b7cee2f373cff80f2548cf6d716f318315024fb2061"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/653.mp3",
      "sha256": "4aed8c7e510be6ab9e1a026bf09b663726efc35bc0e26ddd1b779a151f79f246"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/654.mp3",
      "sha256": "0785492ddab803a91e3923fda9405a4fd1ba9687af7253cf6aa80a0c645834de"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/655.mp3",
      "sha256": "de90bba49660936f7ba274267253c5e23393ed0c45b7e683b532bbcd97d920e3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/656.mp3",
      "sha256": "676dece536aad78f91f1a5c07b36134374281e4a0e97ad151d60001040c97ef2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/657.mp3",
      "sha256": "231acc1e169082cf385559161843a266c3c04c1585890d8b176858b052e1507f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/658.mp3",
      "sha256": "53016abfb81c513e35914060d8d3ad9abc6156ea46d54992404e571ef14f4401"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/659.mp3",
      "sha256": "6ec64c3707e22f9c72b23688106739ddabdbcd5020c5d616460be3dfd8faf120"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/66.mp3",
      "sha256": "3c0994fa65e763bd75de311f3a88f8c8c4cbbc423eff30034971efcd8a1d0da2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/660.mp3",
      "sha256": "813af69a30567be981ad70b14010393951aca058fb98e6522de2aa6ace96ee0e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/661.mp3",
      "sha256": "9c920e8c4f3fcd50199543ec95ff7c7d6213a855ab032b6fc021a81a623327fa"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/662.mp3",
      "sha256": "74d25699168dab00464fbcacd629173053b2922475d2b1b707d7469bc74d0882"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/663.mp3",
      "sha256": "ee50a75ebeaae692715a9fe387405463d4573df47d7a56458f6b1caea17b5736"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/664.mp3",
      "sha256": "0d55ff0dcbcb6fe8fa623303b47cf991c500d84033b1d15b5d22dd4a8c71b5a9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/665.mp3",
      "sha256": "34faa2441cf2b8ad59dd79a047f3f0cbbc389326bd4ab8a49b686969bbceba3f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/666.mp3",
      "sha256": "70f25d3a9ea349e14fa779086ee2dbc46fcdbe570d22ec90f0071c5643c9c0f9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/667.mp3",
      "sha256": "495e22d6c3f763bd7454e8162824b4cc74f02d53d5d831b94e7a535e7edbd628"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/668.mp3",
      "sha256": "1e767876f55e770eea71d9809c6649cf7fd5cf7df83d4180a5a82da1946d2905"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/669.mp3",
      "sha256": "4dee5bfd1f53077315313965580c4c0fccc3afcc404a1bf22d3770e4500ac73a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/67.mp3",
      "sha256": "8586785651badb5c2661e8fab84326071e641dfa14560df52ab603bc1508164b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/670.mp3",
      "sha256": "541687f29620aaa9302ee1437ad8a91e1ea45e8e3d14307f712baf812fa95fad"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/671.mp3",
      "sha256": "4eae8706fced10383df64991a3c32884fae6800d4bea29faacebe532df31fe12"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/672.mp3",
      "sha256": "f483ff7f5ed57a21222639924f4c4081ed4e7c200a74df7598b7dbfe0e75cea8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/673.mp3",
      "sha256": "278b6f166da9736c65f85568b7886d18ed294291c41d492501c78fbac4790bd3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/674.mp3",
      "sha256": "47779798f295b9797f7fa7f973c25bb95959a5275bebb038ba8e7ea62e88d3f8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/675.mp3",
      "sha256": "fad7e79da1315aa272a2eacf13150a9e2d8c08f2d28a5436cbec3a2bb9ffe121"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/676.mp3",
      "sha256": "1a44392e541780aee4e492cb98eb880358755e5f7f06783a5e6538811301a7d8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/677.mp3",
      "sha256": "76ab7b82876d3a5f0f8319664fe995508155653a69751448a78d4dd34aaa0d8b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/678.mp3",
      "sha256": "ed5a7ab863778ad24e4b606aaf7f24d046eecf7cab6438d34f1a69d0b9c8e0e1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/679.mp3",
      "sha256": "02367f042214fbb792d0103d91fcb65483be90a00f6273f5efda43e0103c4be2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/68.mp3",
      "sha256": "482f82849c3d5441857d8535a02e3d5ce8f9a64b3c41cec16187b29455e5c2c1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/680.mp3",
      "sha256": "7b8394dfc7a339b270053ebfa2f26e3665bf0bb48d3d794200f0bf952cb61afe"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/681.mp3",
      "sha256": "bfad10b9c030c162cfd91ff762d1075f1bf705f203001245779c19163fa753bf"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/682.mp3",
      "sha256": "eda4a0898afbd7e93af20a2428c3f20734f47d2c966010ea390cfc86ff8c1d1f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/683.mp3",
      "sha256": "328c79f461c66b28a3f55bea89311b6db072111aaf9deaa036a24c9c633e866b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/684.mp3",
      "sha256": "dd4bbac8893c89a819f26e2185724b46a19856c7c310ac2e8bc0699e4cbba93f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/685.mp3",
      "sha256": "335b889c44438cf59ee76b261f361301f51e42d61afdfbf8c054586f3ee960b0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/686.mp3",
      "sha256": "cc701d637dea8ad1d32fdad2cfb1ca4058b7efcaec8bc2b1d8c538f45fccbc38"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/687.mp3",
      "sha256": "7ba991f5b2697ff60f10f94fc031aa8ed582b97aed413aae19c1683ab71adf69"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/688.mp3",
      "sha256": "6742633cc538834ec55fdfcc55239b8595eac313284e43e69c625400b0e0a004"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/689.mp3",
      "sha256": "0b3dae584eb895559705bf224dbbc32b26c2793ffc4374e7bee94d6c71254cbd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/69.mp3",
      "sha256": "c893bca612080214f4ed67ae01d3be3aeff60f143f1645184b836acf625e201a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/690.mp3",
      "sha256": "a4d9e5b0b804068277919c37b6d1635f50ebf011c2e426ceb4dcfe50412be0fe"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/691.mp3",
      "sha256": "90fd1f0c02c0669a9673afe89a343d2d138c8def7520e4c39c80d8cca2f0ae2d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/692.mp3",
      "sha256": "c957c866bbd699ffd5cb15d732b88b521ba81c5330b9cd763c9c7d348b56343b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/693.mp3",
      "sha256": "5e40c503195bdd33efba42a3d1a41a87170e8a1d6a4c732af00c95c90cd78003"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/694.mp3",
      "sha256": "e47bfc25eed73647397352d07ddcae28f15acfc44c89ca859c4931b9b0f4a4b8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/695.mp3",
      "sha256": "eb36903a678bf39e21cf6811564b1a13d689c66dd918cd5e6396f20e1555f5bd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/696.mp3",
      "sha256": "0697c5ccac8c2eaffc0e0451ba6cb1703e27056ae8eb656aa7daf19e7505bec8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/697.mp3",
      "sha256": "e455038bdbd5c04be724e6b31fb3a138c94c07d3b6e54b0efd43e49476972aa4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/698.mp3",
      "sha256": "dbdda9488bab7dfa729d51f50690e199b1ed87396d43c9fa059500875fa36ec3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/699.mp3",
      "sha256": "314c405ff62300e50d9c702d48543588e4ecbd5110d36a2e053ebe0e37533f73"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/70.mp3",
      "sha256": "09ad979ed6a99214a88cd1608bed175bac3cc976f986e1be015a1122c370aaf7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/700.mp3",
      "sha256": "e0a4d1b36234055c2093fa9fc442e4eb474b4538793b262d5729f82d1ec13887"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/701.mp3",
      "sha256": "8a988f93cd1d34bd4bec483b9aad1d47226a86bc7f9bcf7d426ad6f945c58410"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/702.mp3",
      "sha256": "3091825bd785f239f0aa66e29e445b7d6e7786899e05e706a6c01907395f7187"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/703.mp3",
      "sha256": "ed247a81506142b33f9e04b2fce1cdaf140563e732c761ff3f78ef4bf3ea22e2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/704.mp3",
      "sha256": "ca66db5f6810406d7f13051433ae894a57f68dbdfaa02e68e69365dacceb3372"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/705.mp3",
      "sha256": "53fbc407970f602d2d82e4cc416cd505952b86698e6fb41960d61029061c90ec"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/706.mp3",
      "sha256": "56d716cdbd59d52b1d801606780c0ba25ac2ad773b17dd8341c75255c0eca90c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/707.mp3",
      "sha256": "f87f7b67da5dd13125950a7c4d81d69720c9c9dc4c166cfd425019a262d85d1e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/708.mp3",
      "sha256": "c27fbbeb1aed80b25427187d405f15634eb3f5c34e56b87cc4b0679676ce6aa8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/709.mp3",
      "sha256": "12ef7e6d39ec9148f0b0ef4563513c1deb9adc5f9a4ca52a65b3a3de8589b3b0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/71.mp3",
      "sha256": "90a195132864122e0d63914461917b28370c05c80be7583b0d3482013e54e4a1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/710.mp3",
      "sha256": "b10146f19eb81788ea503b50d9c187f0abf94b512a9c38850524272b4b2588e1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/711.mp3",
      "sha256": "bef4db3f2a42f35956e2c3a1170618c9d29a6523d085470272fe5d167ae6545d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/712.mp3",
      "sha256": "ebca74b09b13d1c1a92ae3d8cf32455664390a86a629908d67dc9a9a82ccfc0d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/713.mp3",
      "sha256": "c9cd8a612eed48333fe73621d2166b983be68fe011cf025261204ab3788c672b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/714.mp3",
      "sha256": "6607a9312e9bf5283a4fd45a3c3cb4dafbfbd00337b8019d486e06eac36051dd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/715.mp3",
      "sha256": "00d8affaf9982b2fb0d8b7920c3de7ecc58610c9637e2a0d410b4bb60e3a543e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/716.mp3",
      "sha256": "d553705d287ff0e0290e03844ba1ea7f18f4f36a99fb2380e2c7c07ecc555a70"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/717.mp3",
      "sha256": "8f43f3403abdb952148be9cac956e134a16efe30110a2304a6980d5c83193459"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/718.mp3",
      "sha256": "ab9e7c4b86e9c01d473a5e3a517c5b43557edc8adf41bb28a076d6ed88f5f67f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/719.mp3",
      "sha256": "e0d52fd68245c471c2c12298b3bd667a2f261b586db1d04916688bc1b95874e9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/72.mp3",
      "sha256": "3b3fe3d5a6a223edbbbab74fa8a49e50f7d4df9cdadf2553cc7c98fbadc79289"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/720.mp3",
      "sha256": "8af1a064e76c4cd2fef27c49603de70c815320ca360762ecc03119a84b8c18c7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/721.mp3",
      "sha256": "ddbec5e92ed4bce38027703d9dd752ee710a80139e918eb53c0a0d7550001489"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/722.mp3",
      "sha256": "a902be1316586e03e224b99be53f3fa108670e50fd59111bcc4376e3bb6720f7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/723.mp3",
      "sha256": "c4a9a04882e3e8f93b291df76d447ed5040fd1a03ccb74269029781208de7f91"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/724.mp3",
      "sha256": "e81bc486f8d9951068d545148668d9933744c3c06eb32cf36a6e070f9a18662b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/725.mp3",
      "sha256": "5a00bfbf0281effd592b25ee1f8e4e1a8f2a4be82abfed611a3e9d49d1b39dbe"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/726.mp3",
      "sha256": "ae5e8b8948a307d6386d1a2e2a39e0679d67b65be92689b6ede797aa85846826"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/727.mp3",
      "sha256": "94171265f96f7686803bcadf6bd975ca53003a0ed82dfca2bcfa12328f457368"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/728.mp3",
      "sha256": "866499ffdc50226c751198a58dee7fc5e188f051fb7aa4de1547879b639b98b2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/729.mp3",
      "sha256": "af27ec5ea17123d0d265af9429be79bf742bb501bb46f4022868f996156c78cb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/73.mp3",
      "sha256": "3d4d2233c4b3e5342b620519224e782c5da46bd6f4f4b1860d78562e83945171"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/730.mp3",
      "sha256": "da1ba3ae514d0dbcc5c03a8f5a27ea46311fb9a935097d35f8e74dba77943655"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/731.mp3",
      "sha256": "98bf3bdd03784a00032bf3f2d304fee665f96c7a7329f13aa33c0242ca2c3517"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/732.mp3",
      "sha256": "c92de5542d284f97d7c2abe4e315b93208403915e9b9feeb41bbf3cb7a162d8a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/733.mp3",
      "sha256": "0ebaca8e4db5fe28d61c4af33365150d92c34880f17cd20f897b4d897c37da8f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/734.mp3",
      "sha256": "adb05839c89ccd5dd2d7b306c6a35b59c77f69bea2d423dadd7386cbab438e2b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/735.mp3",
      "sha256": "5f473b85efd0e18016ee998ab971cd2fd0fed8fa6c4d80da0bb2a205f7075df9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/736.mp3",
      "sha256": "5ae7c9c4059d529446950216000dcc4cf455f38f737dc09849bd7eee782dad99"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/737.mp3",
      "sha256": "8e379ce9c88be392eb09486314e65b01f7f9708461bc3c2198ec63697b39ea8b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/738.mp3",
      "sha256": "fdf84a58d4bc5cf5c4dec7df04b1665a5fa09a3dc1cc46aaf62b0e8b8578d626"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/739.mp3",
      "sha256": "a60aa2cf2ed31b49ea4682ca7ca2fe798a8fdeeedfd1ce6714769f48b2e78a02"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/74.mp3",
      "sha256": "3d33d36994607e1ccd682a64db43098af9d8df948a5e1607597dd8afdd4925df"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/740.mp3",
      "sha256": "75390c871d4a5d8e9e8d811a750d917acf76428e1e5cb88b2339b244c7561a7d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/741.mp3",
      "sha256": "c1a7d77c347628d8a882eeb154088a4fae80d39021f74478ea3a6a0ad10700e6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/742.mp3",
      "sha256": "839cd759b07281486d70b8b0b457d27ec5d2289168f815e2329f7264d8494944"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/743.mp3",
      "sha256": "71b09a056be99a24c3cc66e520889086ef60ea0f803cdbc347799f880ee81db1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/744.mp3",
      "sha256": "589f667bb9a790d70d4277bdb32bc06ec30c0c78d169ae9931da4729bfb737d8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/745.mp3",
      "sha256": "d6591cf68099a6bc45425fa79f7f304837bc5bfee84d4029dcc623c17b6dba55"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/746.mp3",
      "sha256": "de9d95fa9828bbec581ea4707abc49712e09574be1e262cf15f589cf6e4d0f30"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/747.mp3",
      "sha256": "b119b9718067837acf8ece3f972381047d5a30a9e929261eae2790e3ea79d091"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/748.mp3",
      "sha256": "9b14c137eee9880a8358ec965ab617bb7a386352cc1a8e30afac64410fd8cec2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/749.mp3",
      "sha256": "520662d62dec63ab4cad2952c08d87ff47779d5618729a877cce02583555b90b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/75.mp3",
      "sha256": "9df8f56d3b469dfc953e3fecaf1c66d5bb894b80cb50674af2f2129f32bf1cb5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/750.mp3",
      "sha256": "e982b4e4b77bb9ea5b940c785ed5be477855945a7812cde33b0bb769e6e79e5c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/751.mp3",
      "sha256": "aaa45576b89b9b8b0e61e7a811f6f37b8148b4aa1ab5f0b3fd7cc17699cbbf5f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/752.mp3",
      "sha256": "03381342a75303e408ad71726b72c8ff438617a4782b393411cb8a5f6398673b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/753.mp3",
      "sha256": "43a085848a868d67d0d19f2bfcb34c0d5843cc9abf5b600291ac0f05d151a9fe"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/754.mp3",
      "sha256": "8813837e82d998e7389e1fd7f0b4d9e5455be866288c7a36fcd4403deaada171"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/755.mp3",
      "sha256": "7968b51c49117391ebe46a26f95541eefa51a91f646c227b93c6ff6b570b1c42"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/756.mp3",
      "sha256": "c5dd4685d6ce2ba21c322ab2453d328daa0798a0c3a1a432faf7c609fdfa2c61"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/757.mp3",
      "sha256": "4f934402c6525f9763d4d470ef616b47fa9ff2ba45665f1f54203001adc6b47b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/758.mp3",
      "sha256": "dec99e952640f1c46f103b9a525af41102492829c46551fe1b078ebbba527391"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/759.mp3",
      "sha256": "1432005d10dd0c1e50b908b7934efa0ab470b261daf80fd278d5bac662cb8614"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/76.mp3",
      "sha256": "4b2e6422dd3d9567c3f01d36acffec4b7bcb954c00f6cfc2122c50ed662f71bb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/760.mp3",
      "sha256": "aa9a8873e0fc3bceaf9dcd067903ac5442f91b243f15b4074955999780403dc0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/761.mp3",
      "sha256": "6615eec1ba841a95e9392fcd811aea4704290d1f312949630426c2110237d553"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/762.mp3",
      "sha256": "cb02a6552fc9819ca47d54268651a481776e40a7c7f22aa621091bb24c0f932d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/763.mp3",
      "sha256": "5f754e5bdc5c275c18021d149409b6f760aa1304d0bdc5bb70fc37848b7bec4f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/764.mp3",
      "sha256": "606a1c52a3ad5a472202bf3931f89b7b3641d1af59037ae3189bba59ea18a986"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/765.mp3",
      "sha256": "9947c01a9fbe09693431cdaef94420bb97770f344764bd55caf74854e7cfa173"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/766.mp3",
      "sha256": "4bad4f4f08b10b171f063bfcc8f9ecdebfdfca970a050421c64cecc937c229e6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/767.mp3",
      "sha256": "e32daa4ffda668d69650c8b1cb4254c0e977a4f4f03f0c2e8c3c7027d5cd5103"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/768.mp3",
      "sha256": "799d721d9e5b001f5caa30572d270f4105a821671cf5f3bc75427a424b33f49c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/769.mp3",
      "sha256": "ee6a6a71b44e166193c8580c28c630d80429890e7596c7279ec72b021ece069f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/77.mp3",
      "sha256": "74c70f23bd18efdbcda4c6360cd32faceb322394d1e0da0c77e1bc34975bfe52"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/770.mp3",
      "sha256": "70f47f5beba9c01e9fc9a605414096cf6cb9948bbdafd5eeb0cce3f9ea926ff7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/771.mp3",
      "sha256": "90c9ef58980a0043707f376a0ff028df1dfc98f1f03a9bad7bd3a3981e796155"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/772.mp3",
      "sha256": "b594136811f3693af7bcbc35bb7e626976758285ab5882fbf40988186073fb4c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/773.mp3",
      "sha256": "dacadc6463fa32f438ef5b80056bf2cbc97c9d9e5f177a14d956d0de6018f526"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/774.mp3",
      "sha256": "5dd0fca1f34b89d55a4bc4d1a749cfb03fdbbfd2b38ac89d9e7a86e96bbcc578"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/775.mp3",
      "sha256": "2d24e4676b9468be9c7d1554d30e492be0e0564a6fc1c162b5737a9cbc030df2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/776.mp3",
      "sha256": "5308a87fdcba28c03ec3ebd8b304f89e5bd32fcd8f11164e21eb99dfd33847ff"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/777.mp3",
      "sha256": "891fe26d68248f068f2e9654162db78fdd91f29288ff5137b94896ae1f67d83a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/778.mp3",
      "sha256": "b434c966230bec66eb0fda9660924c6464594e7236d77164accefe591dbeeae0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/779.mp3",
      "sha256": "d8a0e65afec32bbe68b701971b947732a3c83b41f9415364a68a000657f51c46"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/78.mp3",
      "sha256": "34a403c3cef2c3df61af91876f146db4e2d2cf605102bcdf47e14f44fc217039"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/780.mp3",
      "sha256": "b218cf4524910a4531467f63529826c9c96090a95584d42ebf9c96815199b5ac"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/781.mp3",
      "sha256": "a5db3996a3efd61dcd471693989ac9a6e3935dd340c3346a80ae0e5f9a0b2922"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/782.mp3",
      "sha256": "1ef8d81ab8e5af5166a8e3daf88d7096e25f948bc924cf6c1e184000e7f65225"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/783.mp3",
      "sha256": "3b58b8519f46b75943d0e5bb240ee1bce5f2d9b56ecb7b9fd68553960ba07ec7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/784.mp3",
      "sha256": "6e32253e0b934b12632f985cef597df8486e0e229018d5324ba698a70af417e3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/785.mp3",
      "sha256": "55bb2fb29341714c8d93240bbd7e3efd7144e95b881db1aec86ddfd5de4a4d77"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/786.mp3",
      "sha256": "68154ce61a7b21287fdf7139a3bb6a598a49b6e796017c934db76d12d5e77e56"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/787.mp3",
      "sha256": "05b18628365b3fda1479f26e66792f39907e7c91b0cd248f39fde60fef6e7126"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/788.mp3",
      "sha256": "e9028f4c1bb4ffa9d884cc402eb0340dfd1501ace2b64c6792d9acfb1399ddc0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/789.mp3",
      "sha256": "01223e100c5bb2cc448d70ed2f7d219ac83961e43a90ef599928d2c2024e74a3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/79.mp3",
      "sha256": "01987bf56492125bdd17e30a885242ecbebcc996f04fd45cb660f52bc83de1e9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/790.mp3",
      "sha256": "36cd935ee0bec06429063ae08cfe261723a5e0255bbeac6fd6c985fb7f483978"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/791.mp3",
      "sha256": "1ceb83f5c73ce8c11c0c614938a860bbeb64477cea43218894c638efef91c697"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/792.mp3",
      "sha256": "c2a23799b7558f8442bc421a3890ae56e3759507a2aa806d90bb069eb86941ad"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/793.mp3",
      "sha256": "feb003d32aaaf563e6cd6a397999a2f716181d01c31bec411b4828d9d05c0ee8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/794.mp3",
      "sha256": "dc5f944070f924d713f4cf1af07cca038acaffd7c7319c1f67c48fe880ba0c4f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/795.mp3",
      "sha256": "631519dfa6092f82477197f1560f5635ff5a9397bfc14affabc530e82aef3ee6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/796.mp3",
      "sha256": "4136585c9cbead393a9ed852e96df13f62f0c9220c9f42be7a76d82b91f1571d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/797.mp3",
      "sha256": "49af451d796b531ea3421407e6778bdad7879db899c3076ccefcc01270383a04"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/798.mp3",
      "sha256": "9b9d764c463a622acdc684e7ec6aaaadf6b61c2b939fe67546dd3c600c20a14c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/799.mp3",
      "sha256": "aee8983682e457781f1650f52df6acb1af9bf6095beae17d981510e2268f4ba1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/80.mp3",
      "sha256": "70d286250b589bbb220575561ffcf9ee40a49f5738b1fc5d4ba8795c8a5ed9c0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/800.mp3",
      "sha256": "ef66388ffd30f4754dd35fe402ff42fdc67ebf69f2b961c2ed871b6fea605b11"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/801.mp3",
      "sha256": "d2f58edc01e7a2d79562031a59a02ab846538098758725b8adc2182473b8b0a1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/802.mp3",
      "sha256": "fce179e33843e138e8ef86fb34197bf4da6db5e8590955833eb0b640bd2afb6d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/803.mp3",
      "sha256": "93de0900428cab134ffa03e8db5312f4d59c306ade4acf29432e496e924b13a6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/804.mp3",
      "sha256": "eff412e8950926830f941afbd4438ee11274eaaa00a2b7335b1e439d424bac23"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/805.mp3",
      "sha256": "9fac0ce28462d1fdafb5e740a5f87dcfa2b1d9d8421f6f5d436bb4bdbedd883e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/806.mp3",
      "sha256": "e9990eae1be6c058ef4e04a9831d795018e9dd1c3151a868f8a56a816d5fb750"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/807.mp3",
      "sha256": "773d257aad575464448dae3104f3d1c38a5021d2e51aef693423158f0a827432"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/808.mp3",
      "sha256": "c91067d3b5fd66043a57830d2ba181a7d08700756d8d0607dc34c7ef184e4093"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/809.mp3",
      "sha256": "f34b3b24ca4e8b9c0224f45f63e0888008c5435b0f9fa93c15e8e49b80120bd6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/81.mp3",
      "sha256": "b221b6d62b91fe452bf9b041e30bb7293ee9cd1191dc9f1c1e19f4d400150949"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/810.mp3",
      "sha256": "0faf65fc1c0bad9736b5125f340ad770daf20f61577418b0b5fd6049e9b90f3e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/811.mp3",
      "sha256": "3f2046ceb9ab8bf2da61c568160b7f9d769dc1c59c644ea5cb9c1a0ccec6e65a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/812.mp3",
      "sha256": "1cc64e7418406975b51f14cf708b35e564d88b81c013d390ac7eb2100392bc52"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/813.mp3",
      "sha256": "de72a96ebead1cd4c670cc64809ad462958b59e222dbb07f56fcb8320eaa67d1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/814.mp3",
      "sha256": "9947c01a9fbe09693431cdaef94420bb97770f344764bd55caf74854e7cfa173"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/815.mp3",
      "sha256": "867b2f3b47dfe912d1477e001d3f574fae1fcebc6fd21374b7b4b321cdd68695"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/816.mp3",
      "sha256": "5ba02ed842147fe2b6afbc125261dcda239088350757ed7f661f9743f435d7d0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/817.mp3",
      "sha256": "e51ff67d4d4f4a91ce123055995e8072b99bc57c728f7a49b47158d9f460868b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/818.mp3",
      "sha256": "b154b526985b8b1cba376668d847ad73741b71b212b075fb0604a70496333acf"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/819.mp3",
      "sha256": "c0ebebc61288291cb51fd4a707e6998f9025d979b5806e2cdf2dff2a90221a31"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/82.mp3",
      "sha256": "9ade5a00a094f09dc80c109a67932aaa2669b37bf662368792d13f9cc76b20cd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/820.mp3",
      "sha256": "20f318280d1ebeaaaa03c96b46773888757f7fb6e15d3b81cd6bb46ca547733c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/821.mp3",
      "sha256": "6ca71390281a5e6faf5036a2148197f45f28a5a866e3f6f37a73efc0673a03b7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/822.mp3",
      "sha256": "892daea89c26cbcdd470555e9172899b868860ea2473eb9d38203d139e763421"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/823.mp3",
      "sha256": "00affcbd7a9fb6e05e9e1477a64edbcde25848f399ebe12ec6f27daedd1c81d4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/824.mp3",
      "sha256": "b4d9fa95da64df8523d9a349148a954ddf4a8b6fce6c3ce2e1730303321ef2ad"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/825.mp3",
      "sha256": "21fe83348194c2dee308676f95e626b9817939795a2c520e6eed4bf1a423d640"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/826.mp3",
      "sha256": "bf0ae743b0e876b8baa7af3fb68bc75f1f5126a4c54710d52ca2ca24a2c61ae7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/827.mp3",
      "sha256": "5be4a00a7222c106e5ccda6abc404cb7181b73dcc43375d8efc111cd5e61d7fa"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/828.mp3",
      "sha256": "a3528945ad5cecdb613eeb3c0d81c2406e5fc0e35d9e7d01b2aaf4ef2d79ff72"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/829.mp3",
      "sha256": "7bd3e3e5757ee5a29e5a300c872b5b840c23a430ec353af2b17776b478b5b71d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/83.mp3",
      "sha256": "52af64b1f3885dcdbad5645f819de090375a42f20b2000751615571819eff202"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/830.mp3",
      "sha256": "000ad2c95b2c849be4279f17b27596f766d7d5761bd84d8b918a064df701685e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/831.mp3",
      "sha256": "97d3f5f0ebe9cac25adb56704e697d0254577f1c7488da3fd16a2744128aa199"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/832.mp3",
      "sha256": "b95e0ac208b51b0835f8db87856a4492098a0df442c954e4c1895aa6bb7c93a6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/833.mp3",
      "sha256": "2a7b3cce74763c9d8b7dadc472397464b4a18d96368ae811059b9942d6b98133"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/834.mp3",
      "sha256": "10e7b6487590b8cb1bfa328c4f485913e3c47b1c9b676f5530425c2e73dabdff"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/835.mp3",
      "sha256": "093c9c35bc6c4675875d322070e8bfcaee7c05ffa93ba20a3f84f509617e6150"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/836.mp3",
      "sha256": "92b19dfd3f2a9211393c375e15fb93e1d7615241b6cab6120c615eb935bdaccf"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/837.mp3",
      "sha256": "4ab9f4a966a4ea674c022d6de25c5678ff32f16564e3d628e61c832f99d398eb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/838.mp3",
      "sha256": "1f89c326aa77b9c1dad793dd12d5c65dda0d8ec18133c84d2af23271054f675f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/839.mp3",
      "sha256": "e9f9106fba34d4e97daf10eb283710afedae8e282afcd40141bdbf1cac6d0c7b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/84.mp3",
      "sha256": "a4fd3ad420f31e71b2b995647ed6f6a5699734e6adf383f2d745e5da2fd1cf92"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/840.mp3",
      "sha256": "8678fd8036bf1d30fff30e1c19fab9fd1594b694d42b715873e19dc5413e552d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/841.mp3",
      "sha256": "0769e7deb5a732fa33830853e351040206068310e9d1ff86a63c7e5c7deee5ec"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/842.mp3",
      "sha256": "c1e1c563cbbd67e57f9748f62c57d589ca1298fb2b37055980243ed5f4f30c24"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/843.mp3",
      "sha256": "25701cc159af0d481635e3bed1f3d4abf46cc3b9008d44e361a5e78f02ffad6b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/844.mp3",
      "sha256": "d7d171cc73bde9707023ddce2a37170171bdf3c2f3243522dfa59bcdd6794915"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/845.mp3",
      "sha256": "4ceda1a1a7a2a3add2f157832ef7db7649ed825c5a5634f292ca259e4d992604"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/846.mp3",
      "sha256": "7eeaabfb03a740fccae8b1ae08e3f34d244f0bf5038fcbeb6c030f7b722608dd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/847.mp3",
      "sha256": "7ee06b746e3a15c69300c0e636b2e7108ef276d4b3d04536e1aab56143edf3f7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/848.mp3",
      "sha256": "6e633dbf1159500fa538692a0cff7af230d49b8ced54dceb9604d4f8da6626c8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/849.mp3",
      "sha256": "5751e5675d7e2bec0308cb00f89319feef96234df2ed7865ffc7c3fe0b52b8ee"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/85.mp3",
      "sha256": "de2c067663b99acde890e6dafd48ec8c2cf1a50508393ee00952ecec9651e538"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/850.mp3",
      "sha256": "1082ab5effec7b436a5bf5d6359891369803be47e7ff7fc80eb75778e731a849"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/851.mp3",
      "sha256": "04e37cc2ce087c6abaae3ba89f08889a91a51849acef1570d8b58a3321b7250d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/852.mp3",
      "sha256": "cf158c9567f5cde893266c25fe0acb39d9629dc47a043b11d9b5697384488f2c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/853.mp3",
      "sha256": "52cc8f9e40a270f0072ca3965f081be083304960ccf343460905be7932442374"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/854.mp3",
      "sha256": "afb25f02e9bc0a79922dde5f3b1860dd6c1cb59b8e81503255bb4461cd63c45d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/855.mp3",
      "sha256": "d715067f46a402f0d769668909fd60d83a8d7c43d46ef200422ddb4411102017"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/856.mp3",
      "sha256": "2c27a80292ca82942cd809b19fe414db2d40ddd2019e2492ef07f0a535b1049b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/857.mp3",
      "sha256": "0769e7deb5a732fa33830853e351040206068310e9d1ff86a63c7e5c7deee5ec"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/858.mp3",
      "sha256": "7962068202a4da9b04d915bc7c27e8da94505a3728b80390855492830fb0c39a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/859.mp3",
      "sha256": "8fbed2c81ed86fe39bc570249aacbd9e7889299a805a2c5765a2b0a08b14db46"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/86.mp3",
      "sha256": "f0ca3b8b42389f42c0a62505c51ae924b39115f71af9a5a90c34b2ab1fd47467"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/860.mp3",
      "sha256": "0f2f44c5ff6980e14138d592885f597245e521cfafa0677b55af0aa2214e1dd9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/861.mp3",
      "sha256": "7cb56a6977704dc943cab8bc90ea8562de6c53115ac782867d01d43e5293b5da"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/862.mp3",
      "sha256": "4192b7daad44407400b090853c9c72e41339f51597d999a945a82f6352d2f599"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/863.mp3",
      "sha256": "c8026dfc550f3a85a0f657baa83a69eb5d52d0e4d8f7b939f4ff4614f3c43f85"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/864.mp3",
      "sha256": "0326a7187e356c8c078295481fea0e0c4fac7ccfe684a1f042907005cf8f3096"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/865.mp3",
      "sha256": "a1c325f6f6690c2a081d94604bb7873d893473b5ed7a9b50617ddc677c61da62"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/866.mp3",
      "sha256": "736d6c3f4d778352929aaf330be5f79f730a7340477899ef552b2cb947847786"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/867.mp3",
      "sha256": "4ee37f54e4d3f1c042a9433eb3ebf5d8f5d2d726a26779f0d6f66892937814bb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/868.mp3",
      "sha256": "96542bf8059a7f55586701225ab541cc6b27d51b346f893c80810339c0519bff"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/869.mp3",
      "sha256": "10066524034a92bc5c3a454239627c4c86bfa0d466fc0deb9d64c5be8f918dce"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/87.mp3",
      "sha256": "ff6c9466485cc829ad253e3cadf5771da7a054a748bbba1c663f7c6acf971af5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/870.mp3",
      "sha256": "142f12d2d18b6be034d854d0e0ef9e684280e26e987745f03e5cb34fbd46ca4d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/871.mp3",
      "sha256": "68ade13107c97da3494c2d67b176803747faea96e2f7ada262b075412a8fdd07"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/872.mp3",
      "sha256": "4eb6ffcb02b9134aaba30e121679eac9b69ed9dbb80002a198d06452716454dc"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/873.mp3",
      "sha256": "ed92d9f832ced39ceda38e1b9d26a26a7665f72e7df708e36d617770b2f8da3e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/874.mp3",
      "sha256": "7a985ce1998f8aea71b5a5156ddf2726b8a3341307ce157328b419d4909eabec"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/875.mp3",
      "sha256": "8413d76a996afaa7e35b72f9db61c41fd52ff429f5d3e92546040e4287f6606c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/876.mp3",
      "sha256": "a5b88f0598142b6f4095a48ac953e372dd48532f3ca91659a85a2d930e2ebdce"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/877.mp3",
      "sha256": "e46825e06b4326c3983c8c695cb6849a0cfd8957eb5a550c76477bc137f42a46"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/878.mp3",
      "sha256": "b7b2a72efe85a2298d2c1c6c6a7a01f820dcfb68e849f55f15b0ebf2901b18a6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/879.mp3",
      "sha256": "fc312e2e1d1a90b3e570f7c1e6071e172633ec019e3acb0d2cfdca8a7d22adcb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/88.mp3",
      "sha256": "5063550e52b0251a1a1c11cb4c45aa3aeeabe92feb30d8fde13d79baf7cb6f5f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/880.mp3",
      "sha256": "760c345a027bac1010d9434ead5191155a1fcbc9442bcb2975d7cacb5891b2a1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/881.mp3",
      "sha256": "144a0411087c753222455f88ae6bf94ef698559c38d1068b3f8daa66a67eb9e2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/882.mp3",
      "sha256": "7a66f8979e80616fac8e820735a88b497e0cdfc1ef1e4058f11ba37f6887adbb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/883.mp3",
      "sha256": "4b2551166e4369bf794630f34c68a0b9cf2a3e5b8d8e781a84f32c4c0be74f09"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/884.mp3",
      "sha256": "ff7472aae0f100e9f665b96327fbfa4c9da63f13a4d031a7753d864bea35cf4d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/885.mp3",
      "sha256": "fc8dddccdc93022a5c6f4ce405b6f231b6cf2834add1cb94feb3fcc9452fadaf"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/886.mp3",
      "sha256": "77078721660f41c5e523a9e3ba1519bd32e7406538f803b8e94d2fb9e83a7d40"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/887.mp3",
      "sha256": "a9b67ae5ce2c4cf136955acf413c91287a1860eafa9eabb34726d92d910bf71e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/888.mp3",
      "sha256": "f5fee96738d5cdb491e8af605984aeaf616017dd9888a6ce2baa2d3ebf91e1d8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/89.mp3",
      "sha256": "0be512108a8ddf54fa1e59fa92d9759b7eb508a448a5a28c37b8b96ee98584c6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/90.mp3",
      "sha256": "de33f000e5f5f3992e7a689f32ec12ca205f743cf4e02f651965224d3a3af94c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/91.mp3",
      "sha256": "cf6a4f8fbd1acb9dee6ed99334888c5015ba4d9217f5a8ab059c9232cb31d9ca"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/92.mp3",
      "sha256": "1b9a69f60d68921c54c821921ada1ab1c1db49755a40f019b323107721fb35a0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/93.mp3",
      "sha256": "d69b9532db034e71dda548ee504e4ca7011fd6eaf7c1838838fd823492256f19"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/94.mp3",
      "sha256": "f2d5ccd091e0bf78857ef3b84934be45eaaf16957e56b8c80fdf6c073c4be986"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/95.mp3",
      "sha256": "16eef01de190d81dc4bef578718828bad1867903c683db8c901edd4a30e92ae0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/96.mp3",
      "sha256": "cf06a9994d1b6a501b6b12bb6f0adefe0d987b5646b74c10fe0db10601d090b9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/97.mp3",
      "sha256": "8f0e231988f36b0d082049a9a4071569965e6d9e953bdc25e2f9d291b6c860f3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/98.mp3",
      "sha256": "39433255d723de12c76b4487d893f4d77d13732991c82f66f2a0def35e83f1d2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/99.mp3",
      "sha256": "5ed1aab2d425b150a2a7ab931bd32fb2921e5fd717cc77bebd7ca18aa4f9f19d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/uk-apple.wav",
      "sha256": "98a29414bfb598a5ba79239c14dc965a316ae485dd5df4fde8931b5b2c608bf3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/uk-book.wav",
      "sha256": "f1b48c06312c32ba2012a26e32c85567cde6d401edb32205f875face04f0190d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/uk-classroom.wav",
      "sha256": "f1b48c06312c32ba2012a26e32c85567cde6d401edb32205f875face04f0190d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/uk-hello.wav",
      "sha256": "f1b48c06312c32ba2012a26e32c85567cde6d401edb32205f875face04f0190d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/uk-name.wav",
      "sha256": "f1b48c06312c32ba2012a26e32c85567cde6d401edb32205f875face04f0190d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/uk-school.wav",
      "sha256": "f1b48c06312c32ba2012a26e32c85567cde6d401edb32205f875face04f0190d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/uk-student.wav",
      "sha256": "f1b48c06312c32ba2012a26e32c85567cde6d401edb32205f875face04f0190d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/uk-teacher.wav",
      "sha256": "f1b48c06312c32ba2012a26e32c85567cde6d401edb32205f875face04f0190d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/uk-welcome.wav",
      "sha256": "f1b48c06312c32ba2012a26e32c85567cde6d401edb32205f875face04f0190d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/grade-7/class.wav",
      "sha256": "4c076a2547750b3e43252d6876fbe4fca10c04e3a97ba007600a36fe3ade51d6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/grade-7/friend.wav",
      "sha256": "bc6b593aa59ac1ddf1390cd3ec12c851d1f0240713d8167d79c7e7b07110a923"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/grade-7/hello.wav",
      "sha256": "ee72e18b9c5251cc1a000ddb4772df7e636f76c50392326ac473b48b47a5fc10"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/grade-7/library.wav",
      "sha256": "bad1c4dfbc4e6c49f771d1f98855787453864303671c7c5ff825219ba0cec014"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/grade-7/name.wav",
      "sha256": "79ff552f290bed40b663566e437565a8057db965ebf164a19509e56e89963abc"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/grade-7/read.wav",
      "sha256": "dc3dc3ce6ebaacefbfffce536448c2b22807d2a2cf273cfb0b80279891b62ce3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/grade-7/school.wav",
      "sha256": "f762102bac515897e767d6267855d877a132e73760bdcaff28e3002522e16062"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/grade-7/teacher.wav",
      "sha256": "49cce1758306b4afd1567bc95027da386ac2c966923efa4ab3a07c3f0d75c21b"
    },
    {
      "path": "backend/prisma/seed-course-gen-prompts.ts",
      "sha256": "e31c7a52508854475dc17a9b48a7f7368495c5c7ccbd7b7a331ec8e2c855e0fb"
    },
    {
      "path": "backend/prisma/seed-data/vocabulary-catalog-v1.json",
      "sha256": "9ad60fdeebec1c50ceaaa78f916db88fa8e4d35fb7f43ccd98bc7e080d69963c"
    },
    {
      "path": "backend/prisma/seed-demo-three-role.ts",
      "sha256": "5804540c237456f582f9dbcb0f438993d91911a42e4e3143468138f0ca5da41a"
    },
    {
      "path": "backend/prisma/seed-vocabulary-admin-demo.ts",
      "sha256": "cc0a69056031f06bfad7081d3dfbba8d01c325d0654f46b23ebf0a53d0ce2084"
    },
    {
      "path": "backend/prisma/seed-vocabulary-catalog.ts",
      "sha256": "7405cdfa2ec7aab1e7dd44f63271f2bfcb512f47f5358cf153d529e2aed0a478"
    },
    {
      "path": "backend/prisma/seed-vocabulary-starter.ts",
      "sha256": "1b14accd4263b88151ddf859b3bee61e19b8e66deceea3c5b5fa1ffed6535826"
    },
    {
      "path": "backend/prisma/seed.ts",
      "sha256": "427d30e2a3e41c3bb393ba98a2d4bbbe368330ad5137e2af1afb89b1506a4e66"
    },
    {
      "path": "backend/prisma/tsconfig.json",
      "sha256": "730b482bc65cce7916bc50db58601578e3532b15f14f925f051c6d337a8d3b8b"
    },
    {
      "path": "backend/prisma/vocabulary-starter-content.ts",
      "sha256": "ceb155eb0435160cbfabb6278392ba94b78ee3f22261ab8bf384c483e41a8065"
    },
    {
      "path": "backend/src/ai-models/adapters/adapter-registry.module.ts",
      "sha256": "95707910af985f36edc13a4f6e5765cf02edf791862a428b936909b0671a3c6a"
    },
    {
      "path": "backend/src/ai-models/adapters/adapter-registry.ts",
      "sha256": "24c08d44c88181ccadf4cc3ca71e53566245c6c5aa5fc3babff9f21fcc824a17"
    },
    {
      "path": "backend/src/ai-models/adapters/base/openai-compatible.adapter.ts",
      "sha256": "5b79fb88fcec7d4f9358352fbf1a365817f3532296612a7003c4f80652c857de"
    },
    {
      "path": "backend/src/ai-models/adapters/classifiers/model-classifier.ts",
      "sha256": "584802c3803e2ac180d9719ac655eb4fcf954dcfe0675e855a2a93744345c019"
    },
    {
      "path": "backend/src/ai-models/adapters/provider-adapter.interface.ts",
      "sha256": "8721da064e2b1261ced74a3992c1886e54f4d1bde648dcf42facb91e85fd0aea"
    },
    {
      "path": "backend/src/ai-models/adapters/providers/alibaba.adapter.ts",
      "sha256": "a34ccfdc022c5a7010b7671e2efb9674b9945b9600c28ebe5facdd8eac9479d6"
    },
    {
      "path": "backend/src/ai-models/adapters/providers/anthropic.adapter.ts",
      "sha256": "eee58518c8d6da599f5cfb77c1b647e2f2f7e262ec9590e3f8976d68066ccefb"
    },
    {
      "path": "backend/src/ai-models/adapters/providers/custom.adapter.ts",
      "sha256": "44569584109b23c579a11b232a075189b1af99bb5f48abc3aeb8e97b8925662d"
    },
    {
      "path": "backend/src/ai-models/adapters/providers/deepseek.adapter.ts",
      "sha256": "7364930958f9007ef8d607ff31540eb5adccd4c2be61633eb79fdf53a3a07a19"
    },
    {
      "path": "backend/src/ai-models/adapters/providers/generic-openai-compatible.adapter.ts",
      "sha256": "8c3442386501ab30d727fd47e1244b477f1c7112aa7431b0df3020c5135cc64f"
    },
    {
      "path": "backend/src/ai-models/adapters/providers/google.adapter.ts",
      "sha256": "3e4715c7653d4d8c62e8af1883c51fbfb3c5f7dd2597c71f03aa307954fc04c3"
    },
    {
      "path": "backend/src/ai-models/adapters/providers/ollama.adapter.ts",
      "sha256": "3704ce11e7062cb9ec5c3e844e0e8e0fbb1eaa758fd4a3b5e271d5982d5d04c6"
    },
    {
      "path": "backend/src/ai-models/adapters/providers/openai.adapter.ts",
      "sha256": "02ded640504db7a4f7408876f5b8a896fd6c74ab76dad25e59871787d33e884a"
    },
    {
      "path": "backend/src/ai-models/adapters/providers/openrouter.adapter.ts",
      "sha256": "3ee2f6ce35161bc22b3ef978fc2d1f532e89067b10ab0b689358c7c0a7ba0e44"
    },
    {
      "path": "backend/src/ai-models/adapters/sorters/model-sorter.ts",
      "sha256": "9bf3a339a0d0b16e2fc39ca091bb22f8b2e83d5cdf2b5902c8616dbfc78c858b"
    },
    {
      "path": "backend/src/ai-models/ai-call-metrics.ts",
      "sha256": "5d072c8680bcf54d611059bcc303a7831d91262187cff232917198052a77c3af"
    },
    {
      "path": "backend/src/ai-models/ai-call-statistics.service.ts",
      "sha256": "daef9fc5dcf1c456f49d11f1b263eeea34b8dd4d578eda6dea6bacb6ae1f3a26"
    },
    {
      "path": "backend/src/ai-models/ai-models.controller.ts",
      "sha256": "07c16df4ef1469695545f8468eca76ca8af011d664a032d7800ba8550d62862e"
    },
    {
      "path": "backend/src/ai-models/ai-models.module.ts",
      "sha256": "a5ad9c4bfa59232657032808e84a2d6d9e747051a6f61e4b021eb5c1824f9992"
    },
    {
      "path": "backend/src/ai-models/ai-models.service.ts",
      "sha256": "edd4a2193204c9718a2722e65f56ed9518601e6ddce61a70af9198f8e51eeda4"
    },
    {
      "path": "backend/src/ai-models/coach-latency-retention.service.ts",
      "sha256": "f8a7ac2026e345f8cf983950dc75ef05ab6ce3baadf57efeda6eb05353f18e45"
    },
    {
      "path": "backend/src/ai-models/dto/create-ai-model.dto.ts",
      "sha256": "89c800984abc2da8da2c7377bda01440c98de3dd5b1c28eb9e901f821e291c15"
    },
    {
      "path": "backend/src/ai-models/journey-latency.ts",
      "sha256": "f5b3a4fc2ef55844beecc1b78c7dc46a1394f468ac274fdb8099d97cfd246a63"
    },
    {
      "path": "backend/src/ai/ai-router.service.ts",
      "sha256": "0ccecf3bae1cd987935d02fe39ea1c013a0735b7b8fcbc25969ea9e6692a2e85"
    },
    {
      "path": "backend/src/ai/ai.module.ts",
      "sha256": "9b995721ab1e5a5bb78d2973510ab391c765bc76401b4fc5e348016396c2bc73"
    },
    {
      "path": "backend/src/ai/student-model-selection.ts",
      "sha256": "c839a5ab0a001116e71f0cb7802a0aca3eb1c4b374350c69b1f0d94932bdb957"
    },
    {
      "path": "backend/src/app.controller.ts",
      "sha256": "9330e0337abcf285d978ed77f7dac085eed525436b6e289da3f79a3f26f7e75a"
    },
    {
      "path": "backend/src/app.module.ts",
      "sha256": "3849f64c9bf8a25c40a55ebe5feb90c97515f074d80e678ef95b9d6bca41fdd1"
    },
    {
      "path": "backend/src/auth/auth-errors.ts",
      "sha256": "6bf12ed72b2c48adeb34ba55563f4e5fadba3546288926d849a04a712a93a6af"
    },
    {
      "path": "backend/src/auth/auth.controller.ts",
      "sha256": "94fc4ccd9318760713a3a7665646d00722eaebe121d12c52c01b070be598d130"
    },
    {
      "path": "backend/src/auth/auth.module.ts",
      "sha256": "348f4caed4fca49442f659840c77b6b40eefab4cdd02c73a617e83e26a9759ba"
    },
    {
      "path": "backend/src/auth/auth.service.ts",
      "sha256": "93bac53ede0485dae7bc769e86a3d8b2a7b62e6eff23fc8fb359377808fc9d3f"
    },
    {
      "path": "backend/src/auth/decorators/active-role.decorator.ts",
      "sha256": "329a82d7e850fe8ce83937f219089cc3422da97f5c71b24a6fbb7d17ee96de45"
    },
    {
      "path": "backend/src/auth/decorators/permission.decorator.ts",
      "sha256": "e6346549d96270ac44905fbfeeeb3453dffd73596689d31e01e31c094390eb8c"
    },
    {
      "path": "backend/src/auth/decorators/public.decorator.ts",
      "sha256": "e4990172ab1e7e8cd49eb16ec9c31641f1acce5eef9f355077c7d42713d71767"
    },
    {
      "path": "backend/src/auth/dto/active-role.dto.ts",
      "sha256": "cd8f76619cfcc423fdda025a92db83ae1daba11f80ae0c9493d0c42a4f8e56a1"
    },
    {
      "path": "backend/src/auth/dto/change-password.dto.ts",
      "sha256": "39369baf82d4161827e12f81718f5ce17f5caab87cd3e890d396d1590003f5ec"
    },
    {
      "path": "backend/src/auth/dto/login.dto.ts",
      "sha256": "0d06cf854eb4b84990337c9cf480d441a14ba8268581c8e502a9281a3dcb420e"
    },
    {
      "path": "backend/src/auth/dto/refresh.dto.ts",
      "sha256": "b95dd9d858f5f7c57dc06ee8c21ce883f3083e8ff49f457dbfcf9b0c1db6c55d"
    },
    {
      "path": "backend/src/auth/dto/register.dto.ts",
      "sha256": "72ee8e1e3cb5a0b39560616b71bf888acbccf7c53be88f166d49a99b039038d2"
    },
    {
      "path": "backend/src/auth/enums/log-status.enum.ts",
      "sha256": "d0b161856b7a28791ec27475c799c96d274a1e43906f97e2618efaea9c19c905"
    },
    {
      "path": "backend/src/auth/guards/active-role.guard.ts",
      "sha256": "f9ab9e34098340ef3bf2bc9c1f5d5cdc1bb275e9c42870029a04ff17ca8a26d9"
    },
    {
      "path": "backend/src/auth/guards/jwt-auth.guard.ts",
      "sha256": "7da9479629040684ffc3a5e5c98914bea0a355dc4d6e875f8feaa92437c564fa"
    },
    {
      "path": "backend/src/auth/guards/permission.guard.ts",
      "sha256": "ae22fe1bf855822a48dd8a4d7e42573b2fc3b0a9a1d1b7b31505e95ef85c1e94"
    },
    {
      "path": "backend/src/auth/strategies/jwt.strategy.ts",
      "sha256": "79de36704dc5effa0141409993563b207867ce27d0d278e37c597e6c0cfcbd55"
    },
    {
      "path": "backend/src/blockify/blockify.module.ts",
      "sha256": "75b298699d2da39adba63c2841835766769738cfc91820a9707c9e8d472c4736"
    },
    {
      "path": "backend/src/blockify/blockify.service.ts",
      "sha256": "2beba527ce889bcef40d03a14ccb6de8bcc6a40f258fec4447608e4571b78081"
    },
    {
      "path": "backend/src/blockify/blockify.types.ts",
      "sha256": "e4f1ad911bd4459d78ed4c00e747feff9abed6d7e513ff28859a827eda02a2bf"
    },
    {
      "path": "backend/src/classes/classes.controller.ts",
      "sha256": "188c43600af95034d113237cb33a74ad1862d2d48c83614e66436b99940a4959"
    },
    {
      "path": "backend/src/classes/classes.module.ts",
      "sha256": "e537bf1d3980a270b1ccdd62089c6e4b4167d1db1b0fbde146a450452b617bf6"
    },
    {
      "path": "backend/src/classes/classes.service.ts",
      "sha256": "3641f519cd674f879902499d7e9b88d18f56c4e55f73a6c0a6c7c9c144c2107d"
    },
    {
      "path": "backend/src/classes/dto/class.dto.ts",
      "sha256": "76405a77509ad067647c0b2fe1d0b7e4b2d7d2ca1c7cf5b3a12f9040544bcd07"
    },
    {
      "path": "backend/src/common/answer-normalization.ts",
      "sha256": "866e35ceaed6617459bb800e60dfea2059cd7792f1842c83d7c12162e2b5b8d6"
    },
    {
      "path": "backend/src/common/common.module.ts",
      "sha256": "b90a19e6877e91d4c5e9b6712b9cd1584fba10ed97e1f2e0138a05b9314ad3e0"
    },
    {
      "path": "backend/src/common/crypto.util.ts",
      "sha256": "2f7cac201e33adf08590cb0e60405e17e31e3893eb427158c168052ffa9d67e8"
    },
    {
      "path": "backend/src/common/filters/http-exception.filter.ts",
      "sha256": "644479f36c13fe3f4724e3d383b0962e6518e7c27f0ba5e974353b459a36316e"
    },
    {
      "path": "backend/src/common/interceptors/transform.interceptor.ts",
      "sha256": "f4fa8405293c6c68ad336dde1e1bb68ffc16bdd7a1bb302779e03a9ec40ee850"
    },
    {
      "path": "backend/src/common/learning-core-http.ts",
      "sha256": "b685f860d8cd716e891a57798401c3f21aa46bfe98f0999536d01290f4624f36"
    },
    {
      "path": "backend/src/common/middleware/logger.middleware.ts",
      "sha256": "6b7c21f8fd9e8075505b54abad8ca1a8bbf6b4a1734478db51a02af9c6532d87"
    },
    {
      "path": "backend/src/common/proxy-fetch.ts",
      "sha256": "9ba6591007a8a9907d5cb5b3a15d9b438c0abfeeb41e17a875a21c49231a7c6b"
    },
    {
      "path": "backend/src/course-gen-prompts/course-gen-prompts.controller.ts",
      "sha256": "cf81c8268f4c843902f9bac4244e4796108a44eb36220ecd3b8f9378a6052d04"
    },
    {
      "path": "backend/src/course-gen-prompts/course-gen-prompts.module.ts",
      "sha256": "a9cb8003923316d531e15421b5f5918b66923a48c8ecac0e1401a62fdebe5cdf"
    },
    {
      "path": "backend/src/course-gen-prompts/course-gen-prompts.service.ts",
      "sha256": "689ab07df84825546a932cca5bd356f399f684e151566f48965aa6157c9eb1dc"
    },
    {
      "path": "backend/src/course-gen-prompts/dto/course-gen-prompt.dto.ts",
      "sha256": "d46a8b65d6e42e3488d814a04c2460d83ba6d373a8f788ea00233a432bae14e8"
    },
    {
      "path": "backend/src/courses-admin/chat-textbook-knowledge-point-candidate-generator.ts",
      "sha256": "67050fbb0cf7671b612c7d8c45717b50f80f318124520acf566228193899a669"
    },
    {
      "path": "backend/src/courses-admin/course-content-binding.service.ts",
      "sha256": "bd962af0e24e08c0c41fc26ff7422a8e60ba990b041a3cd6db108f365b647cbd"
    },
    {
      "path": "backend/src/courses-admin/course-generation-ai.service.ts",
      "sha256": "cc26a1870ffbbfcdd131988cd01236dac8e853d5b99505a8e1b8f4e56b1f5e01"
    },
    {
      "path": "backend/src/courses-admin/courses-admin-learning-round-owner.nest-module.ts",
      "sha256": "a7778a1ccfc0cd8f08221b3018976d50112f5c09fda7a5d955535f59036931c1"
    },
    {
      "path": "backend/src/courses-admin/courses-admin.controller.ts",
      "sha256": "eb4b54fa4b29738982a62a725bc491959db28177eda6a9c3513da867f2abe348"
    },
    {
      "path": "backend/src/courses-admin/courses-admin.module.ts",
      "sha256": "7f05949cb33f7c4e48cc242add6b0e79799ff975e494ed423548a7e66b95dd4e"
    },
    {
      "path": "backend/src/courses-admin/courses-admin.service.ts",
      "sha256": "55609aedbaa19428b921b05edd43fdb0164a54b1fc85c72aca5b2a80d518fdd2"
    },
    {
      "path": "backend/src/courses-admin/courses-admin.service.ts.stable",
      "sha256": "324709ce7575d7d1fbf0ab87dec7f3c1e28c4a3ce4b6cebe1f909ff782711437"
    },
    {
      "path": "backend/src/courses-admin/curriculum-question-bank-import.service.ts",
      "sha256": "9a184a1da5bb89314f7206ab19fc4a4c020a0780e08502c3339c3de82098cbb4"
    },
    {
      "path": "backend/src/courses-admin/dto/course.dto.ts",
      "sha256": "def58716d257e2c30db1075ef6b0bf20f78b1192bf45474dba80ce8191f2ad45"
    },
    {
      "path": "backend/src/courses-admin/grade3-math-course-bootstrap.service.ts",
      "sha256": "5b4a31e656d520ccf34abc78c52374cae091de8f7ec61b2fbc052a337ce8c88a"
    },
    {
      "path": "backend/src/courses-admin/grade3-math-upper-content-policy.ts",
      "sha256": "125426099aa81881ed86e7ad169eed222cf90011182c3147ef77539930a58ed2"
    },
    {
      "path": "backend/src/courses-admin/grade8-math-course-bootstrap.service.ts",
      "sha256": "e133fe53b98db77d60d088ee22fc4ea8d60c096be7429fa0701a05f0134dda09"
    },
    {
      "path": "backend/src/courses-admin/grade8-math-course-bootstrap.ts",
      "sha256": "cc666354fa2ac814e706473746d9316e9999c5fdded35cc05fdacabd52edd017"
    },
    {
      "path": "backend/src/courses-admin/grade8-math-legacy-rag-course-bootstrap.ts",
      "sha256": "40298600568672dc0414b10a0c5d098cac70bd2b00d391e14052d13fe7a0f2d0"
    },
    {
      "path": "backend/src/courses-admin/learning-round-goal-catalog.ts",
      "sha256": "a0bcd3f77faf979c0a99706a4eb32235f63122fcf3bc2a7f56fba9b3eeed2897"
    },
    {
      "path": "backend/src/courses-admin/lesson-fixed-question-bank.service.ts",
      "sha256": "cfb9bf931a19519aa4b3fefcc8b66ee84caf1c472dc9401c0ee6368513e2948c"
    },
    {
      "path": "backend/src/courses-admin/prisma-versioned-lesson-knowledge-point-candidate-evidence-reader.ts",
      "sha256": "1b66e11764398bb5bb1bdfc5a42dd51baeeae7da513a71ba223dc34017e4c7c8"
    },
    {
      "path": "backend/src/courses-admin/reviewed-lesson-knowledge-point-catalog.ts",
      "sha256": "47e306fdd1c110ea2306541311f1dcda4f9686a8bc41e2307532e52be6e77d00"
    },
    {
      "path": "backend/src/courses-admin/staged-textbook-course-bootstrap.ts",
      "sha256": "644075e01c70ae48c5452cf06e08d696ab729e50a91b5d08d96341425226413a"
    },
    {
      "path": "backend/src/courses-admin/staged-textbook-knowledge-base-isolation.ts",
      "sha256": "99153e87396adf6cd12ff57c5a020b011ac35c8fb69904c1719b3b2c10f867aa"
    },
    {
      "path": "backend/src/courses-admin/textbook-knowledge-point-candidate-supply.ts",
      "sha256": "dff3ab6dd5a2441863e8cb6649453ce442fdc07ccb5d8322c2eb7295d548df3d"
    },
    {
      "path": "backend/src/courses-admin/textbook-knowledge-review.controller.ts",
      "sha256": "146f5caef2d527e9f4341959d0862b1f0078d3a1f630b3aa9faca8afc40fb196"
    },
    {
      "path": "backend/src/courses-admin/textbook-knowledge-review.service.ts",
      "sha256": "f9727cb938789a5ecc4f0aca59781496f961c60d7e1f73d0e995a3e5bb95f639"
    },
    {
      "path": "backend/src/courses-admin/textbook-structure-candidate-storage.ts",
      "sha256": "b747f50a561e1af4a50ede4d8ca01792d33ab40e251c662a59398b20ec24f074"
    },
    {
      "path": "backend/src/courses-admin/textbook-structured-content.ts",
      "sha256": "d9f3a4701b39cc88da210337120a6341cd3c1f5095c6d659dfff208c2d2d2940"
    },
    {
      "path": "backend/src/courses-admin/verified-textbook-course-bootstrap.service.ts",
      "sha256": "2e3c5d9da42cdedf37acdc74b4e95c75d6345d72b87b62a08b1bf07c472c9e79"
    },
    {
      "path": "backend/src/database/database.module.ts",
      "sha256": "d0834c562bf5836f994bc9a4cdf6b8cbab58d3ed42c51547697a311a32164d2d"
    },
    {
      "path": "backend/src/document-parser/document-parser.module.ts",
      "sha256": "4f950933c50e951ba76b8d1e00b42f20b6c3c53af6cf61342c684593ba4c3318"
    },
    {
      "path": "backend/src/document-parser/document-parser.service.ts",
      "sha256": "3f634685970a0f0aec1379c6f5568f98d53ded387446a070613cbb7007fdad9e"
    },
    {
      "path": "backend/src/family-learning/dto/reply-legacy-support-reminder.dto.ts",
      "sha256": "2420fe499016eca45aac39881461755c4dc2c2843abf15399d5bcbe4901d1484"
    },
    {
      "path": "backend/src/family-learning/family-learning.controller.ts",
      "sha256": "97647c1ce3330ba196b4586735d9d6bdfc2e4ce2746c7262e3aa0b1300bfa67f"
    },
    {
      "path": "backend/src/family-learning/family-learning.module.ts",
      "sha256": "29e9f45b7b0609313bd250ffe1d8a075040ee1b79fa51c11942bda99a4c81b35"
    },
    {
      "path": "backend/src/grades/dto/create-grade.dto.ts",
      "sha256": "8d69b4279305a4ae8e738f9963d188c9232f5ada6a4ab11005166232725e83fe"
    },
    {
      "path": "backend/src/grades/grades.controller.ts",
      "sha256": "e91601a58785a67cc0612899dbeaa70db0100a09efef2adca66f50d540cc1ec4"
    },
    {
      "path": "backend/src/grades/grades.module.ts",
      "sha256": "71757fb71b27003d4f26268ca7669c88ea5de4ea73e5b6215f758a286bfd1b93"
    },
    {
      "path": "backend/src/grades/grades.service.ts",
      "sha256": "dd40321090a5f9cf018fbf77751dfe58da0a614df1264f0c9e2910b238b92ea6"
    },
    {
      "path": "backend/src/guardian-guidance/adapters/prisma/prisma-guardian-guidance-cache.ts",
      "sha256": "e8c5b59164314c9d41eeaaf14bc83375218d7b53cb0e8372536a167c3b850abd"
    },
    {
      "path": "backend/src/guardian-guidance/guardian-guidance.nest-module.ts",
      "sha256": "968bffb70efaee1ba9d0e3599d707acb883613dcbf39267194b989f74475bafb"
    },
    {
      "path": "backend/src/guardian-guidance/implementation/guardian-guidance-cache.ts",
      "sha256": "878064f4936ed337d4b989fe56ea6d4ffab62d5c9cb96dd5387a777ccf5563e8"
    },
    {
      "path": "backend/src/guardian-guidance/implementation/guardian-guidance-handler.ts",
      "sha256": "5d777371d8f7b6d742ecc50a16ef1135ab68d3ab87e9f11266d3110f0b98bc9f"
    },
    {
      "path": "backend/src/guardian-guidance/public/v1/guardian-guidance.interface.ts",
      "sha256": "c017455c2521add17b79565bf9fdeb7147a378066436ee3222dc25a6662269a0"
    },
    {
      "path": "backend/src/guardian-guidance/public/v1/index.ts",
      "sha256": "0e3fba3d43786906e8ca45b18ff4236045f809c0b9b01a82b7bb954d4d209784"
    },
    {
      "path": "backend/src/home-coach/home-coach.controller.ts",
      "sha256": "e35977ccd59b1de2ae63208e40a7e56b801ba9ba15a72391f26a1e009acfdc21"
    },
    {
      "path": "backend/src/home-coach/home-coach.dto.ts",
      "sha256": "0aa6ece4207081cd189cf9ebe365cb22cd5344fa497d181ca02d0e4fa17a2f5f"
    },
    {
      "path": "backend/src/home-coach/home-coach.module.ts",
      "sha256": "a76ab52de3cc2566a4325af4e35dc330f074e332659c96b0e399b9ee13a2fd65"
    },
    {
      "path": "backend/src/home-coach/home-coach.service.ts",
      "sha256": "346982263db9eec8de45509003fed4d99258af5d27b1095d0a3ae31d3e75a557"
    },
    {
      "path": "backend/src/identity-self-account/identity-self-account.nest-module.ts",
      "sha256": "5d80459edb7c7eea743dee09efa97f1a4a17ac8d30fbbd094f84a36dce53d2c6"
    },
    {
      "path": "backend/src/identity-self-account/identity-self-account.service.ts",
      "sha256": "830c5179e56cfea656e19c0049db22cfbeeb456adf177f096111bf2d78d7b519"
    },
    {
      "path": "backend/src/identity-self-account/identity-self-account.ts",
      "sha256": "66a50f20bddd8f2fede9dc6b91c4e2c46121c9fe194b8c4fae3fd931e38c2e96"
    },
    {
      "path": "backend/src/identity-self-account/legacy-student-profile-compatibility.ts",
      "sha256": "f60acf90e07590a74227d8f51f077eca1e9deab60772b6da91e6e71ca5a811e8"
    },
    {
      "path": "backend/src/kb-instructions/dto/kb-instruction.dto.ts",
      "sha256": "c3cb79ed3e6225cc4fdd2b37c2b7258fef577b94079beb7fb1618c96e2d14f0e"
    },
    {
      "path": "backend/src/kb-instructions/kb-instructions.controller.ts",
      "sha256": "3ed9257c650cb0d97f1d1e2669aa365348b345bd6499fa9d36392672b2a94d1a"
    },
    {
      "path": "backend/src/kb-instructions/kb-instructions.module.ts",
      "sha256": "c573f2af337ec6803263c682d40e1e2afdafa5141a9549e84523cb9ba26a32c6"
    },
    {
      "path": "backend/src/kb-instructions/kb-instructions.service.ts",
      "sha256": "6ff8c523049eb5fdaef419232c4d1b3eb3e20653a5e4a74bbd3ef369568bc2fc"
    },
    {
      "path": "backend/src/knowledge-admin/benchmark-feedback-evidence.ts",
      "sha256": "99f02edc21872edc0086801f9b6ee2c3c5a33dcbf7ff1520c91a8f6511d70f4a"
    },
    {
      "path": "backend/src/knowledge-admin/curriculum-source-bundle.service.ts",
      "sha256": "3893917a06db18e8f5bc1232ac46b956ecddf20a4eabe15be8f93e689857cbdd"
    },
    {
      "path": "backend/src/knowledge-admin/document-import.service.ts",
      "sha256": "a722aae23c8dc17a0bbd8ec7c1d4c6ebf9de07cca1df8bd7a5737baf05ce8900"
    },
    {
      "path": "backend/src/knowledge-admin/document-version-artifact-compiler.ts",
      "sha256": "f627f06672329f8f17982eeda9f18f2992f3ab6125ae99a2af5771d4abd4b710"
    },
    {
      "path": "backend/src/knowledge-admin/document-version-backfill-applier.ts",
      "sha256": "81a56767aacf03194f3ff3f922663f029bc20ae361d67b10205bff43bbac3e94"
    },
    {
      "path": "backend/src/knowledge-admin/document-version-cursor.ts",
      "sha256": "4ca12edd8d35c77a32653ffee5775652e18b4ebc9368c29571fd2ec22485b292"
    },
    {
      "path": "backend/src/knowledge-admin/document-version-pilot.service.ts",
      "sha256": "118ccb18a021acdd31b7283df889bf013fa9f22cfe927a263d85232ce58d6671"
    },
    {
      "path": "backend/src/knowledge-admin/document-version-quality-review.service.ts",
      "sha256": "e755141d7c182dc47b19e2915aef7f468b0c805462c341c412727ac8d962e7ed"
    },
    {
      "path": "backend/src/knowledge-admin/document-version-reader.service.ts",
      "sha256": "d35b6e4f18edff7547b6b741f2f4781ff1e75d742477947cbe0b7212dfad2444"
    },
    {
      "path": "backend/src/knowledge-admin/document-version-write-cutover.service.ts",
      "sha256": "88b66e1d865e4b63f33502c907c6d69a80b5ac3be2d76727c7f8e4a7b2596012"
    },
    {
      "path": "backend/src/knowledge-admin/document-versioning.ports.ts",
      "sha256": "a15df36e621d4f243651c09e7c31955dff374d0f3e2ab5db48863a9385d94bf8"
    },
    {
      "path": "backend/src/knowledge-admin/document-versioning.service.ts",
      "sha256": "70e99d0048f824a20a5487a66c8ce2806ea4245f594fb7fe2f9bb10b18232af0"
    },
    {
      "path": "backend/src/knowledge-admin/dto/document-version.dto.ts",
      "sha256": "1edd9c8be581fa3820a9a93beee693d01aa4b8485fc589d0baf6958eafe618b4"
    },
    {
      "path": "backend/src/knowledge-admin/dto/knowledge-admin.dto.ts",
      "sha256": "dd176602ff21abb66e35313bebf76b5be8f35ec5e7078fbab357a87d6721ec1c"
    },
    {
      "path": "backend/src/knowledge-admin/dto/tutor-feedback-review.dto.ts",
      "sha256": "ba927f98ee4ba1c2943cd46623bb89241e1dc41387a620263dc5f8e36bdc24d5"
    },
    {
      "path": "backend/src/knowledge-admin/grade3-math-upper-production-import.ts",
      "sha256": "14dff3bf0d76985b150a601edadffc918798894d821319aafa8eaea1b56db4c7"
    },
    {
      "path": "backend/src/knowledge-admin/knowledge-admin.controller.ts",
      "sha256": "b330ddc16d7beb7bb70b759f1468d405722cbbbae5c98b4daf6f66fccd48c366"
    },
    {
      "path": "backend/src/knowledge-admin/knowledge-admin.module.ts",
      "sha256": "efadfaccf30a1b6ffd829e51618eef7b2818871aa4a47f39dc49ca089d5eb37e"
    },
    {
      "path": "backend/src/knowledge-admin/knowledge-admin.service.ts",
      "sha256": "c59105d8196b03040b497ff9966dd2af610c1ebbea6fba3a43f02ee23e99a10c"
    },
    {
      "path": "backend/src/knowledge-admin/knowledge-document-processing.service.ts",
      "sha256": "2c96c77ca70313ad3eaa975646ed65773d72b9fce1116342a1ca22ec612e1e84"
    },
    {
      "path": "backend/src/knowledge-admin/local-document-version-source-storage.ts",
      "sha256": "0175e79392e70eb3225ef1dac8433d43be63b7dd557cd41866951649b5676dbf"
    },
    {
      "path": "backend/src/knowledge-admin/rag-rebuild-operator.controller.ts",
      "sha256": "bbae5c1b8e022d037a0cee597548ecd72862a16a9b5b217dca5478d25ffb789f"
    },
    {
      "path": "backend/src/knowledge-admin/rag-rebuild-operator.service.ts",
      "sha256": "6b2631a146daa8622c224764d351c89be7d54e28daf39d5dc031afc821ce7877"
    },
    {
      "path": "backend/src/knowledge-admin/staged-textbook-markdown-catalog.ts",
      "sha256": "91116f6eaf44026f0258f6dd2b66bbdb3bb787d07adea7b9fb3b3038097c3d90"
    },
    {
      "path": "backend/src/knowledge-admin/verified-textbook-import.cli.ts",
      "sha256": "c80c580d74bed6cc2524a4c7559a43be3fb92ea664b4ce962ac9e914ae3c7c6f"
    },
    {
      "path": "backend/src/knowledge-admin/verified-textbook-import.service.ts",
      "sha256": "da199733b1c809f13982a2f78f35c8055b6d7d87f9981b41bf705839a5e42d68"
    },
    {
      "path": "backend/src/learning-core/access/adapters/in-memory/in-memory-class-review-automation-eligibility-source.ts",
      "sha256": "8698cc8c6db2daff626433e0a32bff3323dcdd725c0e42c57a134259d099e978"
    },
    {
      "path": "backend/src/learning-core/access/adapters/in-memory/in-memory-learning-access-audit.ts",
      "sha256": "2eebc2d47b903c6e5dfb7718091ac71961accff669c08ff7575d1adefdcf5d9c"
    },
    {
      "path": "backend/src/learning-core/access/adapters/in-memory/in-memory-learning-access-relations.ts",
      "sha256": "49c8c3ac47e9e28f1ccd7076821b1d929d33e106325105d361505258af8df99e"
    },
    {
      "path": "backend/src/learning-core/access/adapters/in-memory/in-memory-teacher-paper-batch-permit-store.ts",
      "sha256": "4c7e0990c34d6ff139b13eee3ed9898e5be9e1cb3bcf723414c6111d226680e0"
    },
    {
      "path": "backend/src/learning-core/access/adapters/prisma/prisma-class-review-automation-eligibility-source.ts",
      "sha256": "b5969f958c823a8d92cac826dcd2fbf8b70d695cdc83088482228008f9117a08"
    },
    {
      "path": "backend/src/learning-core/access/adapters/prisma/prisma-guardian-relation-changes.ts",
      "sha256": "39af0a80fb3c10fcf2b962e1d4e38dc0f1502c0d61069c9ad23d5ba994c95c0e"
    },
    {
      "path": "backend/src/learning-core/access/adapters/prisma/prisma-learning-access-audit.ts",
      "sha256": "8a261796f4efc21ac71debb8e0a7ceb475787c56cd4d176970a33fe255ba1a93"
    },
    {
      "path": "backend/src/learning-core/access/adapters/prisma/prisma-learning-access-relations.ts",
      "sha256": "a07552d2ee8853932504bf0583087c75569a19053498b0ff8e5218b251cc29ce"
    },
    {
      "path": "backend/src/learning-core/access/adapters/prisma/prisma-system-teaching-review-roster-eligibility.ts",
      "sha256": "69ba16a8eee187152fc07e867003759e2bb5b9734d27b19a8c45bd66a203cab4"
    },
    {
      "path": "backend/src/learning-core/access/adapters/prisma/prisma-teacher-paper-batch-permit-store.ts",
      "sha256": "63d4b747792c9c2494a1952ebdff5bcd15b0a41dd7b99dd68e7b7cfe856ca534"
    },
    {
      "path": "backend/src/learning-core/access/implementation/class-review-automation-eligibility-source.ts",
      "sha256": "1ca150a6d137869d37ca305ec542ea9eb1bb40b802a011f6633e91f3566c5085"
    },
    {
      "path": "backend/src/learning-core/access/implementation/guardian-relation-changes.ts",
      "sha256": "fc9f29f9fd30d53e012e2565b2c2b1361ffd4f04f2eddc7593957afbac833c23"
    },
    {
      "path": "backend/src/learning-core/access/implementation/guardian-relation-fingerprint.ts",
      "sha256": "c919c8d8bc6aba08509941d2f1c84dc41c542e3a5e5c62c5ab9a987f54470da3"
    },
    {
      "path": "backend/src/learning-core/access/implementation/guardian-relation-state-machine.ts",
      "sha256": "c8e93ab1db74da98b163f4b4ab0444dc17f7537888c47e029238f9def9eba51b"
    },
    {
      "path": "backend/src/learning-core/access/implementation/learning-access-audit.ts",
      "sha256": "dc20a76b8d992b163689fb2fe1a2871650229021d39f27667f55042c9bf49091"
    },
    {
      "path": "backend/src/learning-core/access/implementation/learning-access-handler.ts",
      "sha256": "a80f211f270ef1217c19432291e8746229240766f74b39d5fd886cc5fb07b075"
    },
    {
      "path": "backend/src/learning-core/access/implementation/learning-access-relations.ts",
      "sha256": "493ea3e255954231d3b27466c75ff4dae2ead5c0d4ffccaf8a0cc2add65eeabb"
    },
    {
      "path": "backend/src/learning-core/access/implementation/system-teaching-review-roster-eligibility.ts",
      "sha256": "6a3b77849b93b6f9a8721e783af1ecc05c150d805952cbed70a1ee0548a64fb6"
    },
    {
      "path": "backend/src/learning-core/access/implementation/teacher-paper-batch-permit-credential.ts",
      "sha256": "c1088dbe0188c052c43f0b9eeafd76e139e8147c2532b8f7b820b900b0abe31e"
    },
    {
      "path": "backend/src/learning-core/access/implementation/teacher-paper-batch-permit-owner.ts",
      "sha256": "4d797d667a9291aa39c81405c17fbb8894bbaf5fa6c46a0665d6cfdce1485f48"
    },
    {
      "path": "backend/src/learning-core/access/implementation/teacher-paper-batch-permit-state.ts",
      "sha256": "d663eda9de6518ac401f2522fd6bcd9e2f79aa17bdde223a8ce33825a6633c38"
    },
    {
      "path": "backend/src/learning-core/access/implementation/teacher-paper-batch-permit-store.ts",
      "sha256": "1181826cdb5b29b0939b582f32a751b340394925370fc90f74d4c7a0e7a3ddf3"
    },
    {
      "path": "backend/src/learning-core/access/implementation/teaching-review-roster-source.ts",
      "sha256": "0c1bf7ffb0c38be5cf99fb9ee4322bb773680cf496ed79a0f17ad39505f52b0a"
    },
    {
      "path": "backend/src/learning-core/access/learning-access.nest-module.ts",
      "sha256": "8276aa5d363927bea0e72fce0f697a205cd6a45ca11ce49da5118c8fa61fe717"
    },
    {
      "path": "backend/src/learning-core/access/public/v1/errors.ts",
      "sha256": "de83b7effeaf22d2e5a718c53b9bb4a88d1958b6c1bf12589bccb09b4ad98553"
    },
    {
      "path": "backend/src/learning-core/access/public/v1/index.ts",
      "sha256": "237f5bc8a57d675083515136d5d3d1563273f39ee91054ae99e0e7a697813c0a"
    },
    {
      "path": "backend/src/learning-core/access/public/v1/learning-access.interface.ts",
      "sha256": "80b871077141f24e0db52a03f6cef0547c0f89c46563ae359461ceed9c7599b4"
    },
    {
      "path": "backend/src/learning-core/access/public/v1/tokens.ts",
      "sha256": "bc7f44620d83436f07c927c3f03c68ed0856c9e3c6b1bbce8e357275c883df17"
    },
    {
      "path": "backend/src/learning-core/adapters/ai-gateway/chat-gateway-routing.ts",
      "sha256": "2bd2d5f4f6eed13e76e5c4639eb9fa0eea8f01110b65d519ea8e66b1c554a35a"
    },
    {
      "path": "backend/src/learning-core/adapters/ai-gateway/gateway-runtime-config.ts",
      "sha256": "2c5b67eafa8d001058862ec117362da47ed9c657b73e10e1ad09cc3ce9b23a0a"
    },
    {
      "path": "backend/src/learning-core/adapters/ai-gateway/http-chat-completion.adapter.ts",
      "sha256": "5676994118f81286cef1bd65602ae4d1b861b195afa350c4970fc20ffce79886"
    },
    {
      "path": "backend/src/learning-core/adapters/ai-gateway/http-embedding.adapter.ts",
      "sha256": "be71044edfced76b62c9b5cd77efa2488d4acb00d9453263e976eb2f136735ac"
    },
    {
      "path": "backend/src/learning-core/adapters/ai-gateway/http-speech-synthesis.adapter.ts",
      "sha256": "b24d8f69683a956088fd8e295f0445dc393c879a1f9674178a61cd21c750fd16"
    },
    {
      "path": "backend/src/learning-core/adapters/ai-gateway/http-voice-transcription.adapter.ts",
      "sha256": "ab8049530c53c73102bac775a54f4aca61a1a9653e6e7e98d04e207263a08790"
    },
    {
      "path": "backend/src/learning-core/adapters/http/paper-assessment-candidate-review.dto.ts",
      "sha256": "912cf9f6fc45a99e399033d321d61c6ccaa350bbbbc5c9844eb1b80333e16991"
    },
    {
      "path": "backend/src/learning-core/adapters/http/paper-assessment-confirm.dto.ts",
      "sha256": "08a9ba1591a860388d7552a2d65f1ddce47facf2ce4736d921b68f6c1ec966dd"
    },
    {
      "path": "backend/src/learning-core/adapters/http/paper-assessment-reviewed-selection.dto.ts",
      "sha256": "3f6448aa6f1c78a633a4f94441cf0e94cc564f7d36fd41cae06a592d7220fef6"
    },
    {
      "path": "backend/src/learning-core/adapters/http/paper-assessment-upload.ts",
      "sha256": "20772e22cd0e31cca5752d793c2130e2672fb560fff32d3acaf065a30b59940a"
    },
    {
      "path": "backend/src/learning-core/adapters/http/v1-legacy-response.ts",
      "sha256": "83724404e883843c1c856b37103d53e91af61adbffce44afefcba2741b019368"
    },
    {
      "path": "backend/src/learning-core/adapters/in-memory/in-memory-chat-completion.adapter.ts",
      "sha256": "7d63e19f328be3e7909aad6b59a3a2d47a70df490358860bc82349628cffbb9c"
    },
    {
      "path": "backend/src/learning-core/adapters/in-memory/in-memory-correction-attempt-processor.ts",
      "sha256": "d35fe8e8759d8794f4ed2db1ca63bcb0e70fa31d7be369597c74d8ac4c80b891"
    },
    {
      "path": "backend/src/learning-core/adapters/in-memory/in-memory-embedding.adapter.ts",
      "sha256": "8d15cf372de5bbca3b4feea6d61a29c2c16fed8e9e775ec21fea27386d747bf7"
    },
    {
      "path": "backend/src/learning-core/adapters/in-memory/in-memory-intervention.ts",
      "sha256": "002e6960eabd11f970237bbc63bed94a02cbb756c45956771437da548ee06998"
    },
    {
      "path": "backend/src/learning-core/adapters/in-memory/in-memory-learning-unit.ts",
      "sha256": "50e62d5e845073382f75edcd6b250ceeea0002ba355ff7f64042e1ea5cf65ba3"
    },
    {
      "path": "backend/src/learning-core/adapters/in-memory/in-memory-paper-assessment-attempt-store.ts",
      "sha256": "fbd153a77cc652415f315c3963e8f1d5d5ba386b2841cc8eba051b5ec8e21d0c"
    },
    {
      "path": "backend/src/learning-core/adapters/in-memory/in-memory-paper-assessment-batch-store.ts",
      "sha256": "d67cfb3611b70e144267b4ce17f2c4df2280013543f872f6db3b78e310ce7acb"
    },
    {
      "path": "backend/src/learning-core/adapters/in-memory/in-memory-paper-assessment-ocr.ts",
      "sha256": "26c235c13b5336af7148fce94c2101f3d3dcc491cc8b7e870e9c0a2683d60a81"
    },
    {
      "path": "backend/src/learning-core/adapters/in-memory/in-memory-paper-assessment-upload.ts",
      "sha256": "5dfe13f2090ecddaa497d7cb9b1ae359d156f0cd1f63619dd5a83ca252981d6d"
    },
    {
      "path": "backend/src/learning-core/adapters/in-memory/in-memory-reviewed-whole-paper-store.ts",
      "sha256": "29cd4c16ad372dd7a551fc6362e12bcfa1d9d7e866fc1dfc5eda0ab3e1a09a4f"
    },
    {
      "path": "backend/src/learning-core/adapters/in-memory/in-memory-variant-practice-attempt-processor.ts",
      "sha256": "ae630bf1048a47a2de8d828cfc3b1a8f477c971fb8e4b937f613512ec662ac0f"
    },
    {
      "path": "backend/src/learning-core/adapters/legacy/content-supply-compatibility.ts",
      "sha256": "4ba8c954f4e6af7a70d302fdbabb057a4c24a81fde0e3d6455865d4c74af8697"
    },
    {
      "path": "backend/src/learning-core/adapters/legacy/legacy-tutor-learning-unit.ts",
      "sha256": "e8c97bbccffdb05dc2b423637f49d27aba9b8089d319126e19ad9244a729e123"
    },
    {
      "path": "backend/src/learning-core/adapters/llm/llm-teachback-evaluator.ts",
      "sha256": "40aa20786282251e9edc8173bafbe7e37266e85439fa9e5e6d2fd3762e4e1902"
    },
    {
      "path": "backend/src/learning-core/adapters/llm/llm-teacher-task-grader.ts",
      "sha256": "1085e97a7cd21e873d198c93a9e52f11c64c52d95d8cadce0acbda12a8e92d4a"
    },
    {
      "path": "backend/src/learning-core/adapters/nest/paper-assessment-recovery-pump.ts",
      "sha256": "8f8eb38d8064baecd9ae9e9631cb47d9041cace60e40631ee7cf5ff0baa3f106"
    },
    {
      "path": "backend/src/learning-core/adapters/nest/reviewed-whole-paper-publication-recovery-pump.ts",
      "sha256": "a44959709b33d5d2a601228b6798f2bdf86c721be28c1dc78566a7254ac8f5bd"
    },
    {
      "path": "backend/src/learning-core/adapters/ocr/local-paper-assessment-ocr.ts",
      "sha256": "9ec1c582db77b0cb9fa1f08ddeadb8a0d27686ea877f688323f19aef536e52fe"
    },
    {
      "path": "backend/src/learning-core/adapters/ocr/local-reviewed-whole-paper-ocr.ts",
      "sha256": "4256db1e805c2348619860ca4ee3597b988b6a467faf8ff38325fe56a2c014a1"
    },
    {
      "path": "backend/src/learning-core/adapters/ocr/unavailable-paper-assessment-ocr.ts",
      "sha256": "bdf0814b4ef1bd5bf95491da13133e31cc4868b6d53724c737f5aeaf1a150727"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma-tutor-answer-identity-owner.ts",
      "sha256": "7a89fd36e6ba4af29d82f3b9cbb5088ad381e1f7d07840be87adb49eb7bf4cf3"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-correction-attempt-processor.ts",
      "sha256": "9e279a554da6ed6f13e469c9d30d99e70f335f26e8fd2734d40f2ff4009458e3"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-learner-today-task-reader.ts",
      "sha256": "6b831a54a191f71d8a8fd49a6a037378dad66231361428ae27bdd404584f3990"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-learning-task-scheduler.ts",
      "sha256": "1452ed0e917cefb60c9664eafd461143437ed1e6bf3d965b190f2e206e8fe966"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-micro-assessment-grader.ts",
      "sha256": "5a60433fb1d96017ac9ad6c8d8ea3258cd3c1a6109af8abbfaea7bc712f36678"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-micro-assessment-recorder.ts",
      "sha256": "f8050a6c319910c364bd812ddfd28ee428cee0082008f114cc1fc1afe72285b3"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-paper-assessment-access.ts",
      "sha256": "72f6198ea2157f5240aaf22be92bf9f0812c797bea7460f434aa56705ca67deb"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-paper-assessment-attempt-store.ts",
      "sha256": "c348ebd233c6651bf34c0215ff916ca1b59273a2281cfbbe742f18244893dc99"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-paper-assessment-batch-finalized-outcome-source.ts",
      "sha256": "bdc3aa1ff7376165c0d1f886fa67883fff067b39ae243168c8b08fcb800c84f8"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-paper-assessment-batch-result-snapshot-source.ts",
      "sha256": "1f7fe4f9e37730670a8f6fb0441466f59e91f3b03c1cda0eaacb490dce63e8a9"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-paper-assessment-batch-store.ts",
      "sha256": "4438897908c4b6f16d3292070f0db8d382be4c53063658ce13b7e868d47a7c52"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-parent-support-processor.ts",
      "sha256": "3a300de41f3222b21632eb4bc72b7963b870c10d994622ea11b9c29e55d22e53"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-plan-item-materialization-processor.ts",
      "sha256": "14bd32f9c2a25f46b8d1aa6c821af535a8b50f087125ea58d169aefcfd86c4e1"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-reinforcement-cycle-recovery-source.ts",
      "sha256": "b7a630600b7bfeee66df0b2dd508fc3e77e5ac2e2976a8abec2770e8941a0be6"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-reinforcement-practice-source.ts",
      "sha256": "ac8f6fde94e18c9f82adf1abbf96f43c210832912f3c4080d29446a49cbdc4ba"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-reviewed-whole-paper-manual-revision-store.ts",
      "sha256": "f6c2f7f7f871dc4fe0c84b2c2c6a6785ec8fd2c76379367191ffaf31eb204074"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-reviewed-whole-paper-store.ts",
      "sha256": "5854e4311efcc3b306dbf9ca3c9c5441eacc82b3af6b522b0a9e800663085df3"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-spaced-retest-question-source.ts",
      "sha256": "9d9b83997fca6340ce2404ed2fc53ad4a357c9e507b2879a2ad30fa1df55cbd0"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-spaced-retest-recorder.ts",
      "sha256": "f8db315dde018f716fbbd213475ec6835165a79c312fc7df1eac16f44622c387"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-task-completion-processor.ts",
      "sha256": "f95ffbc446ea191ea21342ea109e6c65633365c47b5ecb7eb7b2a505f7050c0a"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-tutor-conversation-knowledge-base-access.ts",
      "sha256": "020a5532aa6fd93dc295460bca8449e17e1552b139608041dc6700f46947c210"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-variant-practice-attempt-processor.ts",
      "sha256": "8c4ce9c32685730d29e5cc235f114f4014eb1c0f513db2041d0e8d9587ba15e3"
    },
    {
      "path": "backend/src/learning-core/adapters/upload/private-paper-assessment-upload.ts",
      "sha256": "224616f5ddd84124459e501763530375707ffb29ce8b014063bca91581080427"
    },
    {
      "path": "backend/src/learning-core/assessment/adapters/prisma-learning-assessment-store.ts",
      "sha256": "d61140883c47e936c85d947ded27cbba356d24e42716f85bec1c1a961f488edf"
    },
    {
      "path": "backend/src/learning-core/assessment/implementation/learning-assessment-handler.ts",
      "sha256": "5bfce61b6e3ab40757d8e5bc0eea81911b6789d4c33f73ffb01b20e0ad5729d3"
    },
    {
      "path": "backend/src/learning-core/assessment/learning-assessment.nest-module.ts",
      "sha256": "5f609aec7de8815c48ecf5ee31247735e9fe27d80eb2279bb65bc877ab725ec3"
    },
    {
      "path": "backend/src/learning-core/calendar/learning-calendar-policy.ts",
      "sha256": "427110d0ba8d0476025b7df48f35579abb7dc3c052f9579f6bdbf60907ac76c5"
    },
    {
      "path": "backend/src/learning-core/coach-action/adapters/prisma-learning-coach-action-store.ts",
      "sha256": "34385b87c350b31f404eef53ba32357ea7acb33e8d10fd777faf51dd0b802248"
    },
    {
      "path": "backend/src/learning-core/coach-action/implementation/learning-coach-action-handler.ts",
      "sha256": "b34b8f6fa4e1dd029c958f110322322c974060660d4c9543740d1f9093663e26"
    },
    {
      "path": "backend/src/learning-core/coach-action/learning-coach-action.nest-module.ts",
      "sha256": "77ddd959371bd13df2776d2e9c302cdd8199e82165d09b97957d1d4eebb39c56"
    },
    {
      "path": "backend/src/learning-core/coach-action/public/v1/index.ts",
      "sha256": "f1e27dbc9840884c671a2d657a9c1d2bcd139aa41356c48de9089b20dba223d8"
    },
    {
      "path": "backend/src/learning-core/coach-action/public/v1/learning-coach-action.interface.ts",
      "sha256": "215864c9b4b52f6bf8ef45ada271b60c149eb1dbffc42c21d97cf9dfa6654345"
    },
    {
      "path": "backend/src/learning-core/collaboration-reminder/adapters/in-memory-collaboration-reminder-store.ts",
      "sha256": "f76f5ca8cd1cc24283ce6bd1f29aaad878f8ef908a329de2bb7d24740c17e748"
    },
    {
      "path": "backend/src/learning-core/collaboration-reminder/adapters/prisma-collaboration-reminder-store.ts",
      "sha256": "6e345425dd9c8ed4907b8ed2dedca7a76a63a848a98e08231ff7831770905dd3"
    },
    {
      "path": "backend/src/learning-core/collaboration-reminder/collaboration-reminder.nest-module.ts",
      "sha256": "516fc51fca07159e66ec40fd9c3a5f78c1c06f0a9663b464bec25ccda834a719"
    },
    {
      "path": "backend/src/learning-core/collaboration-reminder/implementation/collaboration-reminder-handler.ts",
      "sha256": "5925528b0b14d0e540c9c473fa511aa9dcfee2ceebb7f4552332ad1ba87cb605"
    },
    {
      "path": "backend/src/learning-core/collaboration-reminder/public/v1/collaboration-reminder.interface.ts",
      "sha256": "58801a3455484f760b0e0d938667bee417f4ac6ffbce4ea2c5bf2f28cb254073"
    },
    {
      "path": "backend/src/learning-core/collaboration-reminder/public/v1/index.ts",
      "sha256": "9a5c741f642fe1fc767dcbe09743d23e9bbbdf6f9fdf2f466e62f5cad5333915"
    },
    {
      "path": "backend/src/learning-core/collaboration-reminder/public/v1/tokens.ts",
      "sha256": "d5cd5837f0f2cc68270217b006a63f87514895dfbfc98ab5707495c07ed6fa46"
    },
    {
      "path": "backend/src/learning-core/compatibility/learning-unit-evidence-context.ts",
      "sha256": "1332885ce0448464b1186bb6e77105f2aa3d560f3673d1c00ee4d2ba9635f8af"
    },
    {
      "path": "backend/src/learning-core/content/adapters/chat-textbook-question-generator.ts",
      "sha256": "b1752cab2e2cbaf0de3139ec866efd1596c74279d677f845314a80a7fc65d157"
    },
    {
      "path": "backend/src/learning-core/content/adapters/in-memory-content-supply.ts",
      "sha256": "e6e16c835b3af79c18811a0261c5a9ec7699e92dbdf8ec66739cbb1e077e3a27"
    },
    {
      "path": "backend/src/learning-core/content/adapters/in-memory-question-supply.ts",
      "sha256": "63b729f7cdaf3a4fb0e120495f0499fac961fa3bdfd95fe5bbd66701f4b454ea"
    },
    {
      "path": "backend/src/learning-core/content/adapters/in-memory-teacher-task-scope-resolver.ts",
      "sha256": "aef56e272f8a16c392e63702da562ea146acec35ea2412ce022f6de41f60dcf2"
    },
    {
      "path": "backend/src/learning-core/content/adapters/prisma-content-access.ts",
      "sha256": "148ae31948bc0d25252e6b3c8a35dace4ba2ac316b3ce856ee7d9f6e891acfc2"
    },
    {
      "path": "backend/src/learning-core/content/adapters/prisma-content-catalog.ts",
      "sha256": "3249c07dba023cb5a8772bac958fb5e9541bb0b6a265a70cf50eecaec79e4738"
    },
    {
      "path": "backend/src/learning-core/content/adapters/prisma-content-supply.ts",
      "sha256": "5047324f4480f25e453fdb91f537fabcd3bf5b5426baf056a79ce35fabb78f40"
    },
    {
      "path": "backend/src/learning-core/content/adapters/prisma-grounded-question-draft-store.ts",
      "sha256": "1683fbeccc8ec3c56e66136e8f5e3c109429f4de6726fe926f0b933db4d0b117"
    },
    {
      "path": "backend/src/learning-core/content/adapters/prisma-question-authoring-draft-store.ts",
      "sha256": "83f31b79cb600c7f8f2411d18984f89b76ac4786d192cc68458b8427b3d18fed"
    },
    {
      "path": "backend/src/learning-core/content/adapters/prisma-question-authoring-scope-guard.ts",
      "sha256": "34867aa9fa72b3918499e3655dda4efdacc5a20f134dea350ebd7c189bf25f28"
    },
    {
      "path": "backend/src/learning-core/content/adapters/prisma-question-import-batch-preview-reader.ts",
      "sha256": "b9525e1044b3feae6018c6dad0f8454a7819f2a0e41570151f56ab528c5a75ed"
    },
    {
      "path": "backend/src/learning-core/content/adapters/prisma-question-selection-snapshot-reader.ts",
      "sha256": "f16163bb60584dae1ad7afb55293fbe9174b8cc922c14228b39cae16e579cfc6"
    },
    {
      "path": "backend/src/learning-core/content/adapters/prisma-question-supply.ts",
      "sha256": "fafd37312f1536217aa2cfa5d53c19fe24885b403e7fa64135c4beff631be5c1"
    },
    {
      "path": "backend/src/learning-core/content/adapters/prisma-teacher-assignable-content-source.ts",
      "sha256": "4395af755255b1ceca765c22f3607b7c46b380df660e2fe3b7b5a1b63fc53946"
    },
    {
      "path": "backend/src/learning-core/content/adapters/prisma-teacher-task-scope-resolver.ts",
      "sha256": "9b82a103f60459ae63e9eed226c123df8d55c676ffb1777213df0159b1e7d9e4"
    },
    {
      "path": "backend/src/learning-core/content/adapters/prisma-versioned-lesson-evidence-reader.ts",
      "sha256": "65345201fa0ce176271a503e17e4cab946f2063b07569da0e210c4cf2fc193de"
    },
    {
      "path": "backend/src/learning-core/content/adapters/private-source-file-reader.ts",
      "sha256": "db377f76765a320783a27b0d455456c0f0151d0c2525db3840c86ebd133b68f2"
    },
    {
      "path": "backend/src/learning-core/content/content-supply.nest-module.ts",
      "sha256": "680f3b0a41b7d74372277030ee1b1d704db7ee100834482c86ac88274f575af1"
    },
    {
      "path": "backend/src/learning-core/content/implementation/ai-generated-question-bank.ts",
      "sha256": "90e3cf8b89b159714766eac57641e7ded91aa839ac495146a43457ce97b91544"
    },
    {
      "path": "backend/src/learning-core/content/implementation/canonical-content-supply.ts",
      "sha256": "1622dcfdd793d882078b3343a19623ea863a82e3055b1f59e5710f335d4a234a"
    },
    {
      "path": "backend/src/learning-core/content/implementation/content-access.ts",
      "sha256": "ffd612db95e91fee264fe40db02ab5df36b681e0294ff2e98fd6058ab60e8b0e"
    },
    {
      "path": "backend/src/learning-core/content/implementation/learning-assessment-question-selection-owner.ts",
      "sha256": "1954f6825b6abfbec69c6ac91a98b757b7e397518869a4740fda99f98118aed6"
    },
    {
      "path": "backend/src/learning-core/content/implementation/learning-round-content.ts",
      "sha256": "4872ba5911658935e73116bfa598c5e586b6a753a54cab350207f4643cfa58a9"
    },
    {
      "path": "backend/src/learning-core/content/implementation/learning-round-question-selection-owner.ts",
      "sha256": "d44f9932f23d5fb1ed589831099dd7ffdb22aea3b9465ff3f64d0b9cac9bb75c"
    },
    {
      "path": "backend/src/learning-core/content/implementation/lesson-grounded-question-supply.ts",
      "sha256": "71e3cfdf16f685006dda5b2043116adfa52480ac73719bc5216a0753601e89b7"
    },
    {
      "path": "backend/src/learning-core/content/implementation/paper-question-selection-owner.ts",
      "sha256": "b044529312e472d2cb41aef20e6f730007b5410254be4698831d8127fc0a7a2c"
    },
    {
      "path": "backend/src/learning-core/content/implementation/question-authoring-owner.ts",
      "sha256": "883a0cfcf35c9b1667d76e00725fec68c99c27f28d14ae39aadbef60a9175046"
    },
    {
      "path": "backend/src/learning-core/content/implementation/question-authoring-row.ts",
      "sha256": "a93543131efdfcdb255fdb6a5fd3e90743857e08dc492e59d3335a31c86e5065"
    },
    {
      "path": "backend/src/learning-core/content/implementation/question-authoring-scope.ts",
      "sha256": "c8185f28ad8b28e6389334deabbf695b200e508ee0ceddd1921922b92c0448dd"
    },
    {
      "path": "backend/src/learning-core/content/implementation/question-bank-markdown.ts",
      "sha256": "95165e76d3ef8e14034c0a4e76582eee7e85989d1e0971648b2b0cb2821426c2"
    },
    {
      "path": "backend/src/learning-core/content/implementation/question-review-owner.ts",
      "sha256": "6b4721bd704bd8870991539b4b2410a27b1e4ceb28cda518ecd02caeb9f6fdc8"
    },
    {
      "path": "backend/src/learning-core/content/implementation/question-selection-grader.ts",
      "sha256": "aaa3c280c846a1e2f4aae02bcc4034421f9a391fa690b26f4b69f36d01655ae7"
    },
    {
      "path": "backend/src/learning-core/content/implementation/question-selection-snapshot-reader.ts",
      "sha256": "a902aec7c1c81be2581b3611d8e21660075b19fc81bd21816beb5a5447610f54"
    },
    {
      "path": "backend/src/learning-core/content/implementation/reviewed-question-content.ts",
      "sha256": "a041d7b7eb66703e005ca5426e384047dce8e94d02d13258966471c3ea309fc5"
    },
    {
      "path": "backend/src/learning-core/content/implementation/reviewed-question-selection-snapshot.ts",
      "sha256": "9e3f4af15c169c70b87a65eaf366cffdac3198fd9e7f6073cc3e9de03506a059"
    },
    {
      "path": "backend/src/learning-core/content/implementation/reviewed-whole-paper-question-snapshot-owner.ts",
      "sha256": "aba5947b6055e1a8bbcf9ed584587590e4d9d95ca60477e59dadbe7bbfbf39af"
    },
    {
      "path": "backend/src/learning-core/content/implementation/teacher-assignable-content-source.ts",
      "sha256": "00d9c89b7ed888acf24e95af72c5a8be0b0387fc9ffe85eee42fabf2a893e9e1"
    },
    {
      "path": "backend/src/learning-core/content/implementation/teacher-assignable-cursor.ts",
      "sha256": "db67ea5ac6c40952890b17c4968cd62e670347930d7dadfa3bb6e3cb7a846f35"
    },
    {
      "path": "backend/src/learning-core/content/implementation/teacher-task-question-selection-owner.ts",
      "sha256": "498bd57755c28c86ad5fecfa7b4edce31c9ceadffdbc92e085d99c15a3a70ae9"
    },
    {
      "path": "backend/src/learning-core/content/implementation/teacher-task-scope-resolution.ts",
      "sha256": "783f23678639bb09af21bf07f03dadd1fe37696ea29c48ef0f5eb2be4a00a764"
    },
    {
      "path": "backend/src/learning-core/content/implementation/written-response-content.ts",
      "sha256": "ad62b08fa3165f9a82716f856df478f41be5400745001741086f41cdf2c75cce"
    },
    {
      "path": "backend/src/learning-core/content/public/v1/content-catalog.interface.ts",
      "sha256": "d2a8ec70aef000bcb39a3a024c29c369ae7ceed418c61a16e3bd3b4cdb08f6ad"
    },
    {
      "path": "backend/src/learning-core/content/public/v1/content-supply.interface.ts",
      "sha256": "0ddcb97b354d0bb940a14536ddfc3a69eb8a4cddb5955ed40362a18e0d22c5d8"
    },
    {
      "path": "backend/src/learning-core/content/public/v1/index.ts",
      "sha256": "99a4f18ce523bbc4c3b85e45b7a702b7195a4a010a4c772d9026957a4811ea61"
    },
    {
      "path": "backend/src/learning-core/content/public/v1/question-supply.interface.ts",
      "sha256": "2253ccc0d0d3baad0cfd7a8b3881cad3992cc6fe96e6531944c1a52f62f05154"
    },
    {
      "path": "backend/src/learning-core/content/public/v1/tokens.ts",
      "sha256": "ad3daf60bd93cacadc6f9547f2539e926dbdf34438802d9c0e177bb54b05f5c4"
    },
    {
      "path": "backend/src/learning-core/correction/adapters/in-memory-wrong-question-book-reader.ts",
      "sha256": "4f7c24b3c4b3a6a828ca7638a4b70fe3d8724c32c16e816c696be14dce7cbd80"
    },
    {
      "path": "backend/src/learning-core/correction/adapters/prisma-wrong-question-book-reader.ts",
      "sha256": "a5efb8a11bde33047de6ef36633545a3ae5db32778e54beeb7e1c0b366094f59"
    },
    {
      "path": "backend/src/learning-core/correction/adapters/prisma-wrong-question-lifecycle-processor.ts",
      "sha256": "a1c264bcaf68fc06482510644e5ca5f41702c0b7be4132ed095709b2b1c62bd3"
    },
    {
      "path": "backend/src/learning-core/correction/adapters/prisma/post-class-wrong-questions.ts",
      "sha256": "e7788b8f71fc6eec7df68fbf48c34407bd529d5ccd651a5ec67b8acff40d39c7"
    },
    {
      "path": "backend/src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state.ts",
      "sha256": "d9a2b234b1d04b6856f99e9b16a51d1c501b90c7382f1b5e2cbab3259b0545ce"
    },
    {
      "path": "backend/src/learning-core/correction/adapters/test-center-teacher-reviewed-wrong-question-recorder.ts",
      "sha256": "ea82ac5b965b303dd32634bd5256a8495ed0d091ef889e8f63eb5e3cffd2726c"
    },
    {
      "path": "backend/src/learning-core/correction/implementation/wrong-question-book-handler.ts",
      "sha256": "a5546be7b0a83e23c770ed1d740ae0353b47dcb035a7bea20c81f6678efe7cd5"
    },
    {
      "path": "backend/src/learning-core/correction/implementation/wrong-question-book-legacy.ts",
      "sha256": "94e945eedb8007d5d32abd627033ff5d1f781f6c180138b7fd415b11e0545e21"
    },
    {
      "path": "backend/src/learning-core/correction/implementation/wrong-question-book-reader.ts",
      "sha256": "f827b235b6bad9b05c538ffaffce1948142e495ba8b80bf6ad1920c90ba0d60f"
    },
    {
      "path": "backend/src/learning-core/correction/implementation/wrong-question-lifecycle-coordination.ts",
      "sha256": "690586e9eef3571428549760baf6403551c4b105d7370b3c7a741c4ccb0dfe40"
    },
    {
      "path": "backend/src/learning-core/correction/implementation/wrong-question-lifecycle-writer.ts",
      "sha256": "1b2291532bc62b1370f3cfcdc7dc71d7d4512539a444a99a30943cb211f8c30a"
    },
    {
      "path": "backend/src/learning-core/correction/implementation/wrong-question-progress-history.ts",
      "sha256": "9a5eaf0a3fc946cdb2a9a64dcc4474a817d7759885c8460c19cedc0fe4b10fea"
    },
    {
      "path": "backend/src/learning-core/correction/public/v1/index.ts",
      "sha256": "4ea16e68e0c72ed21ec60f0a4e70dbd7347e20ae104d8dd3889c6c9d7519cbe2"
    },
    {
      "path": "backend/src/learning-core/correction/public/v1/photo-collection-owner.interface.ts",
      "sha256": "ab45ad58dabe9504dd1e7a278a1fa04ff182af852bebb31ec97bfdbc2aa452a9"
    },
    {
      "path": "backend/src/learning-core/correction/public/v1/tokens.ts",
      "sha256": "48ba173474d0407f7e2f83a4cf1b406bd3ebf08cb8a5dd02c2e852457eed4e37"
    },
    {
      "path": "backend/src/learning-core/correction/public/v1/wrong-question-book.interface.ts",
      "sha256": "d976558f4887ac2de23d41223deffab00bcee5dc6b52d17cbd2951460af6b60b"
    },
    {
      "path": "backend/src/learning-core/correction/public/v1/wrong-question-coaching-owner.interface.ts",
      "sha256": "91e2e0f25b914dd801b793c75d71bbc93394c2b7cdfc4d55c85ceaa4ced616e8"
    },
    {
      "path": "backend/src/learning-core/correction/public/v1/wrong-question-notebook-owner.interface.ts",
      "sha256": "3bcd6dd48007ccf55e371b574cfc7f9003ccd73ae2a55cfb05377749764173da"
    },
    {
      "path": "backend/src/learning-core/correction/wrong-question-book.nest-module.ts",
      "sha256": "e3becf80f8786c1f3a80b7ffd43f4f6bcf37e76a75d83d5b87f62e9ea88719db"
    },
    {
      "path": "backend/src/learning-core/events/adapters/in-memory/in-memory-learning-event-outbox.ts",
      "sha256": "c401867bca4daf3aacceae3f58ffa5719b441393da802384c471f1b8171b4882"
    },
    {
      "path": "backend/src/learning-core/events/adapters/in-process/in-process-learning-events.ts",
      "sha256": "bea217d487999e57689100820ea83739a722c0ff0c85225bd858b91043068264"
    },
    {
      "path": "backend/src/learning-core/events/adapters/nest/learning-event-outbox-pump.ts",
      "sha256": "583ddad89c7df6ad4abbdb54b895dd443b76e8255313e4e0b7a8aacfc8cc5251"
    },
    {
      "path": "backend/src/learning-core/events/adapters/nest/persisted-learning-events.ts",
      "sha256": "f9e9cd0529e557721c3e901558540a2d521695cc6b6d32eeaf84ca057a5f8638"
    },
    {
      "path": "backend/src/learning-core/events/adapters/nest/teacher-task-follow-up-lifecycle-subscriber.ts",
      "sha256": "243f1a306bbbba84476ea6d33e331465a970a240d981ebb11faf2d8eea72c16b"
    },
    {
      "path": "backend/src/learning-core/events/adapters/prisma/prisma-learning-event-outbox.ts",
      "sha256": "bd8bd97fdfee2d27e0bb1f3da52a2c383d9298f21f911e4e790f411213aee9fd"
    },
    {
      "path": "backend/src/learning-core/events/implementation/learning-event-outbox-dispatcher.ts",
      "sha256": "06ae4980535a57dbf2c1e20ffdc63cd893ad0e42e7829fd7d52a2633ba91d89e"
    },
    {
      "path": "backend/src/learning-core/events/implementation/learning-event-outbox.ts",
      "sha256": "441b046b510bc71ad772c3e1f2f39d2d56e0ae3c904dcd7f9cbc717c28b64612"
    },
    {
      "path": "backend/src/learning-core/events/implementation/teacher-task-follow-up-lifecycle-reconciler.ts",
      "sha256": "2521cb560e278f1308586cf088fe4d513f467872ed79cf0dd3b7ad7b52db5ef3"
    },
    {
      "path": "backend/src/learning-core/events/learning-events.nest-module.ts",
      "sha256": "33338b4df65d7e25f1d63b2ded278c28d437b544a3ebf8176cb9d7925c22746f"
    },
    {
      "path": "backend/src/learning-core/events/public/v1/index.ts",
      "sha256": "d6efcfd18213c09fe6acd1f9261b0e35dab65e160a4aa927da70e224e0891321"
    },
    {
      "path": "backend/src/learning-core/events/public/v1/learning-events.interface.ts",
      "sha256": "075c156392e8f32bcb5a252c7b3e22f6f7009d58c114d480c528185bb46fa70d"
    },
    {
      "path": "backend/src/learning-core/events/public/v1/tokens.ts",
      "sha256": "d9948eed5a05642980cfbc12d3842e6c5da264b969144131aefb4651972a711e"
    },
    {
      "path": "backend/src/learning-core/evidence/adapters/in-memory-learning-evidence.ts",
      "sha256": "e341e799c9c14e1a2846805a697ae880162a33f8e8275b56cf845012981e702d"
    },
    {
      "path": "backend/src/learning-core/evidence/adapters/prisma-learning-evidence.ts",
      "sha256": "23599eb533f45edb9b36a7becc0232acc8599afcf17b9290a854d1b7c6bad400"
    },
    {
      "path": "backend/src/learning-core/evidence/implementation/evidence-payload.ts",
      "sha256": "556c0770b0bd46c6d98e5de81662e586286b887880b7730e07581ca5fcd14abc"
    },
    {
      "path": "backend/src/learning-core/evidence/implementation/learning-evidence-recorded-event.ts",
      "sha256": "b81233a4255de49f76da488481be972cbc12bacc9242c57b5956f4268518f091"
    },
    {
      "path": "backend/src/learning-core/evidence/implementation/learning-evidence-source-version.ts",
      "sha256": "01eb888af1ab14b8ad2cfa84e13caa8ac45e952a6c790caec1c5f8b60eea733b"
    },
    {
      "path": "backend/src/learning-core/evidence/implementation/periodic-summary-committed-evidence-fence.ts",
      "sha256": "afe00521edb504d976cbe8700a429ce7b99124fd966994da0424df357f28a280"
    },
    {
      "path": "backend/src/learning-core/evidence/implementation/validate-learning-evidence.ts",
      "sha256": "5846d4ae0a7987c62e5a24b1ac7dba3bac66ab01944fe490f3dfcc5585cf34da"
    },
    {
      "path": "backend/src/learning-core/evidence/learning-evidence.nest-module.ts",
      "sha256": "15e89498f8fa34ecfc2c42b963657d869ddfc2b15bf5a10ee96b5259736d1451"
    },
    {
      "path": "backend/src/learning-core/evidence/public/v1/index.ts",
      "sha256": "03bb5595f13e6bc6d4aa6cf9dd4d8c1f2110d66a2e76c59bf497818968240add"
    },
    {
      "path": "backend/src/learning-core/evidence/public/v1/learning-evidence.interface.ts",
      "sha256": "d3e32dd6f3e4c268d74747273a39cdeb78dc6ca0e66b0d744d6feba48064aef5"
    },
    {
      "path": "backend/src/learning-core/evidence/public/v1/tokens.ts",
      "sha256": "795f852812281bdf9cde9d161c7950de56722dc01f0cb31966a79f2e6d341f03"
    },
    {
      "path": "backend/src/learning-core/five-step/adapters/prisma-lesson-five-step-store.ts",
      "sha256": "8d332c1b9aba9d1b602cfb12ca56a2c3b27f2880a730c7f3e392b0d9bc3f81f6"
    },
    {
      "path": "backend/src/learning-core/five-step/five-step-summary.nest-module.ts",
      "sha256": "f3750736485382ce927bf52ce4adc2dc9bd9000a1df86f56d653ef25a5a3c744"
    },
    {
      "path": "backend/src/learning-core/five-step/implementation/five-step-reflection-answers.ts",
      "sha256": "766cc1216710b519393ab6de6b353302412d637c8c223693a6a42c57737db0cc"
    },
    {
      "path": "backend/src/learning-core/five-step/implementation/lesson-five-step-progress-handler.ts",
      "sha256": "f545885f0dab5354db777f9df41caed9ce19e2a2a8ac59bc9b66f89f88435d57"
    },
    {
      "path": "backend/src/learning-core/five-step/implementation/lesson-five-step-store.port.ts",
      "sha256": "a821b0bfdd9a02404062d82688053f5d355259842bf5ce7e3f88948d6e4db824"
    },
    {
      "path": "backend/src/learning-core/five-step/implementation/post-class-completion-evidence.ts",
      "sha256": "5ff5f39b610f73b8c41f34f51dbcbc558bb1938640e52dd64a4cd9f2a73ce190"
    },
    {
      "path": "backend/src/learning-core/five-step/public/v1/five-step-summary.ts",
      "sha256": "3c202ffcff4d07f65fa4383fa923da19ec1b2add0277dda6d5fa2fc2c47e0a7e"
    },
    {
      "path": "backend/src/learning-core/focus/adapters/in-memory/in-memory-device-focus-port.ts",
      "sha256": "da2bd673b9c958085075bb6518afdabac12d507a0f0869be02cb63c20e911d9c"
    },
    {
      "path": "backend/src/learning-core/focus/adapters/in-memory/in-memory-focus-timeout-scheduler.ts",
      "sha256": "9b207dfb0e159c251a08736d878222e17cc556648ee499ad522a9a7b86243b0d"
    },
    {
      "path": "backend/src/learning-core/focus/focus-session.nest-module.ts",
      "sha256": "3f39b9bb94087efcb6c6926bc8d889dff85b3e9ed6c72d4442cd42e7a043e08d"
    },
    {
      "path": "backend/src/learning-core/focus/implementation/focus-session-handler.ts",
      "sha256": "24d135428d5e3f03eb79a85435668893460c0ddd10bbcaf4ab66273e8b9aadeb"
    },
    {
      "path": "backend/src/learning-core/focus/implementation/focus-session-ports.ts",
      "sha256": "4601a4111bd5fa0ac78a158e1cb5da9a681710eb5c82250ae4455a48eb7acd3f"
    },
    {
      "path": "backend/src/learning-core/focus/public/tokens.ts",
      "sha256": "d01b0606c7123841a5c46789efcc05368b2b8bdce78a20486ac9e1d5854b0df7"
    },
    {
      "path": "backend/src/learning-core/focus/public/v1/focus-session.interface.ts",
      "sha256": "ca62593157ddcfa0c00232be1ab5e3904f1203414c7f726699905f2081a45f04"
    },
    {
      "path": "backend/src/learning-core/focus/public/v1/index.ts",
      "sha256": "bb3abaa60306c1f5b52d63f3cb189f3e9aa821a8002aad832c6f155ff9ddbab2"
    },
    {
      "path": "backend/src/learning-core/implementation/answer-normalization.ts",
      "sha256": "b2d0b42a2c45963a01b13ff828720ef6e2b468f92f40d4eec62048a1121a7ccc"
    },
    {
      "path": "backend/src/learning-core/implementation/canonical-learning-ref.ts",
      "sha256": "b6ce48a77e96d2baa19bb21fd2e3b1e8a79c6e40d9a0cb3ecd911e1ce378da8b"
    },
    {
      "path": "backend/src/learning-core/implementation/correction-handler.ts",
      "sha256": "d557df315370e39b325e4ae4d6f53c20240a2979f9a169bd7d771f1f17fa36b9"
    },
    {
      "path": "backend/src/learning-core/implementation/intervention-handler.ts",
      "sha256": "0fd466c7c51dfd5cea1c6cde8e60ddc20a0c1bf96b0d0a5294dc67c8ead2ab37"
    },
    {
      "path": "backend/src/learning-core/implementation/intervention-ports.ts",
      "sha256": "994cbbfa344fc78ee56459743399d74325a9c4686fffbd0eecfb1d5d5de52726"
    },
    {
      "path": "backend/src/learning-core/implementation/learner-course-project-access.ts",
      "sha256": "2021c9f21815577a003784b6e4f7a3dcf82a5aed7bc035ccd9436d8baaf4bd11"
    },
    {
      "path": "backend/src/learning-core/implementation/learning-projects.ts",
      "sha256": "c5724c53fa197e5eb5c1ac760600380f0d9b8391ce8a6b401e8a5c98eda98790"
    },
    {
      "path": "backend/src/learning-core/implementation/lesson-source-version.ts",
      "sha256": "351abbf5a7bdc74394a6d767e50c6ac09a7bd0e50081d3238a847890a2e4d517"
    },
    {
      "path": "backend/src/learning-core/implementation/micro-assessment-handler.ts",
      "sha256": "360e1f3b8b5fd9d41262a9089f9c5f88c9c0022609b7fe39804df9c5fcbf6465"
    },
    {
      "path": "backend/src/learning-core/implementation/normalize-learning-core-error.ts",
      "sha256": "f0a0693997a9eb74d957dccbf155f9c608a62fba1ccf87df20b58c85655fca2d"
    },
    {
      "path": "backend/src/learning-core/implementation/paper-assessment-batch-handler.ts",
      "sha256": "f8cf450cab11ac31c23889f0c444aabe3c8d8745ea8e9c74e0b2b8fa160b9c84"
    },
    {
      "path": "backend/src/learning-core/implementation/paper-assessment-batch-intake-orchestrator.ts",
      "sha256": "57211474f0a6e9c33b68fd849161603fc942b789e08bb4f28feda0d90607adc6"
    },
    {
      "path": "backend/src/learning-core/implementation/paper-assessment-batch-progress-reader.ts",
      "sha256": "013221fa13a7314879d4fdac614c63f5ccebae8185bbbe359246924562ab75e8"
    },
    {
      "path": "backend/src/learning-core/implementation/paper-assessment-batch-result-access.ts",
      "sha256": "aeea6590a908cee24eeb73219857fd3d8976cb705b68c5cb96da048da66958e4"
    },
    {
      "path": "backend/src/learning-core/implementation/paper-assessment-batch-result-aggregator.ts",
      "sha256": "f9724361dd07f641e01c169e65f2866e0d40c7129b88c07acf39c811c4b918c9"
    },
    {
      "path": "backend/src/learning-core/implementation/paper-assessment-batch-result-reader.ts",
      "sha256": "8e2cdd41a41546b36f09452b2e6b94d5e8a2fbbcdd69da2679e7419657b7262e"
    },
    {
      "path": "backend/src/learning-core/implementation/paper-assessment-batch-result-snapshot-source.ts",
      "sha256": "13340ee11095d40968dd26bbc401ec5cf9a7a1b148d0737be0b1e2c90a230960"
    },
    {
      "path": "backend/src/learning-core/implementation/paper-assessment-batch-state.ts",
      "sha256": "95d411479ffb515cdc7d1d5a8378fbc129106479804c74ba837258a5dc026184"
    },
    {
      "path": "backend/src/learning-core/implementation/paper-assessment-batch-store.ts",
      "sha256": "f1ddf8f11e00bf5410039e4107c0df258fce04c436e0383e11337a8ccdec3d51"
    },
    {
      "path": "backend/src/learning-core/implementation/paper-assessment-confirmation-receipt-reader.ts",
      "sha256": "d0dba01ed3a469c6f261be7b8d1962393a2ccabbc0fac88deee39c1a1f7d7a3e"
    },
    {
      "path": "backend/src/learning-core/implementation/paper-assessment-handler.ts",
      "sha256": "8922d941bd24fff3cf67e2edfa2ea92d895253272928f776e283b269eee30eeb"
    },
    {
      "path": "backend/src/learning-core/implementation/paper-assessment-recovery-pump.ts",
      "sha256": "4649537fa6209298f5eff3c852a2d5e6159a190ae9bd6b03cdb3eed56827bc60"
    },
    {
      "path": "backend/src/learning-core/implementation/ports.ts",
      "sha256": "fd1ac447bed9c50bcd9385f8ede89d804cba8d885774716398a8da2f6ae208e5"
    },
    {
      "path": "backend/src/learning-core/implementation/reinforcement-cycle-handler.ts",
      "sha256": "dff0b97a199da221d3bf9005777e619e64526f6eacf2fbf62e28fdcd00706259"
    },
    {
      "path": "backend/src/learning-core/implementation/reinforcement-cycle-recovery-source.ts",
      "sha256": "02fcf9a7cba1d04d6e95478a7d8e41f8ebce23cecf1be8be546919f558ac59da"
    },
    {
      "path": "backend/src/learning-core/implementation/reinforcement-practice-handler.ts",
      "sha256": "18db16d03d8cee0c66f6c16f994ee8d87646d4084383e23b7611894d36c5df6c"
    },
    {
      "path": "backend/src/learning-core/implementation/require-command-learning-ref.ts",
      "sha256": "6cc7833fd0d6573b140c2eb51aa4adb6b69dd625ddc70a56bc2cce29e698c1bb"
    },
    {
      "path": "backend/src/learning-core/implementation/reviewed-whole-paper-authorized-reader.ts",
      "sha256": "da394120f4bde4c030d21be26cc622afa3a93537e4ce4c587779358a1cf4f091"
    },
    {
      "path": "backend/src/learning-core/implementation/reviewed-whole-paper-batch-authorized-reader.ts",
      "sha256": "60f32f0cd12b363005f3acb809d220690bca1d42d612cda903bac4f985fd1884"
    },
    {
      "path": "backend/src/learning-core/implementation/reviewed-whole-paper-batch-coordinator.ts",
      "sha256": "ba5a6312902e0abb037ace5535618c0d1526b83f0fd3ae61be40ac40d441976e"
    },
    {
      "path": "backend/src/learning-core/implementation/reviewed-whole-paper-handler.ts",
      "sha256": "7b21abaf85f64eaee79af91de0fbb83618ba80231158455433c2bf1d4d7e9023"
    },
    {
      "path": "backend/src/learning-core/implementation/reviewed-whole-paper-intake.ts",
      "sha256": "8a847dd285967b6e6031463945f20f9e31821558fdc7a41254043834008f09ce"
    },
    {
      "path": "backend/src/learning-core/implementation/reviewed-whole-paper-manual-review-handler.ts",
      "sha256": "57f12422fc2ed41851cebbf6bd009577f7cbf2b688f387d783fffc2ff2c04e5d"
    },
    {
      "path": "backend/src/learning-core/implementation/reviewed-whole-paper-manual-revision-store.ts",
      "sha256": "0e9de311c88d2a38a2bb02ce3e28a1f4f9c4d889cb55351dbc34ed9a68e8051c"
    },
    {
      "path": "backend/src/learning-core/implementation/reviewed-whole-paper-manual-revision.ts",
      "sha256": "a9b522e9a6ef9eb57035c0522f0ab0fa4e221ed9896ad9d29af3afc5b8a18d3c"
    },
    {
      "path": "backend/src/learning-core/implementation/reviewed-whole-paper-ocr-port.ts",
      "sha256": "b176a446a2703d74ba57e16c4c6a03fbe065c5625125d363fc0c1da587a7ba63"
    },
    {
      "path": "backend/src/learning-core/implementation/reviewed-whole-paper-publication-recovery-pump.ts",
      "sha256": "fe5ce188e5123bcc3ef923b412f0ceb1718f1340d7b58f70bcdd98d33bf6ae58"
    },
    {
      "path": "backend/src/learning-core/implementation/reviewed-whole-paper-state.ts",
      "sha256": "08d1c1c076f0ad1b72a53ad3580632a162efe58a55423fdd097196c384e39d8d"
    },
    {
      "path": "backend/src/learning-core/implementation/reviewed-whole-paper-store.ts",
      "sha256": "158dc56c96bba2e72644c51d699450ba3b33f92ab0d73d91d70cfd10563aa0fb"
    },
    {
      "path": "backend/src/learning-core/implementation/reviewed-whole-paper-workflow.ts",
      "sha256": "4dd9a69561d26bd0842bd5c4429c872b26df5d86f82c8dc0d2aa8626bdc1217d"
    },
    {
      "path": "backend/src/learning-core/implementation/routed-learning-unit.ts",
      "sha256": "adb946abe56d24015a5f3f1d4b39bb0931bcbaf8dda71be09e2612cf8de3c76a"
    },
    {
      "path": "backend/src/learning-core/implementation/spaced-retest-handler.ts",
      "sha256": "4865f344d38bf799993a227bbf241c262b7f309f04aaf537fc034a68f9a4726f"
    },
    {
      "path": "backend/src/learning-core/implementation/spaced-retest-question-handler.ts",
      "sha256": "2ec9bf487657ac25d24c31c3098d7fe4ae15b68269bb5fa2c931fe8ebc1714f7"
    },
    {
      "path": "backend/src/learning-core/implementation/task-learning-context-resolver.ts",
      "sha256": "1ebfeb0db86a6c481ac02f11ad9c5942d6b138d1a0dfb63e1ed2c9bc854b1e26"
    },
    {
      "path": "backend/src/learning-core/implementation/teachback-handler.ts",
      "sha256": "c617ec419b70f9e36e9ff4c19fc4b6fd9999171bbe8d95ec105f7002312edaf7"
    },
    {
      "path": "backend/src/learning-core/implementation/teacher-whole-paper-batch-mode.ts",
      "sha256": "fe1dc511fdaac2545ac8a147f047cd5e94255000e96bcba0a5900147a6cc83c0"
    },
    {
      "path": "backend/src/learning-core/implementation/tutor-answer-identity-owner.ts",
      "sha256": "32012d2b79a1434b4be0005151516bacfc58e1e533841cc7f1e4ec4033ddfc5d"
    },
    {
      "path": "backend/src/learning-core/implementation/tutor-answer-identity-transaction-participant.ts",
      "sha256": "7fd6a32510a089112aab96a8cc12f67481b23ea439f589e74cf0106f28d2ee75"
    },
    {
      "path": "backend/src/learning-core/implementation/tutor-conversation-handler.ts",
      "sha256": "72ee7bd6aad6312da15395c29a6fe6a489dcf23b0ab00912a2394bbc3fb16d13"
    },
    {
      "path": "backend/src/learning-core/implementation/tutor-conversation-knowledge-base-access.ts",
      "sha256": "909d061d7aca5fa2360bf5f2e8f068b30522ff490ccf843201dac8b181b1ab1a"
    },
    {
      "path": "backend/src/learning-core/implementation/validate-ask-command.ts",
      "sha256": "03a4f00997b1efb2239d948a9ac49c60920efbabacbeb57ab79ffc730d4318d3"
    },
    {
      "path": "backend/src/learning-core/implementation/validate-learning-ref-result.ts",
      "sha256": "749480d3cbf445cd9cdbbe028cbb0efd9074e4ed07964be66097d79089f1e150"
    },
    {
      "path": "backend/src/learning-core/implementation/variant-practice-handler.ts",
      "sha256": "cf4c5b5ccbef936ca09cd72871f0c4c53ab9d051c27690f91fb5a888733e53a5"
    },
    {
      "path": "backend/src/learning-core/implementation/whole-paper-batch-projection-composer.ts",
      "sha256": "66713417dcf1cef7799747737e11c9bbd38a408d77925fe124d49c477555ca87"
    },
    {
      "path": "backend/src/learning-core/implementation/whole-paper-batch-safe-result-reducer.ts",
      "sha256": "b20dce4254b8fbb2a851a4a3ff3397a4f4fb7a23970c34e5c4dc304f26d5d671"
    },
    {
      "path": "backend/src/learning-core/implementation/whole-paper-batch-status-aggregator.ts",
      "sha256": "db06329a9427165296713a6123d5898678c3ee7c8e1beaf691306ad5b60e7a0a"
    },
    {
      "path": "backend/src/learning-core/implementation/whole-paper-common-question-reducer.ts",
      "sha256": "830e420bfc08698da5cda4c5e86fafee6aa52185555f395fbde482f2a6b5a343"
    },
    {
      "path": "backend/src/learning-core/implementation/whole-paper-knowledge-point-observation-reducer.ts",
      "sha256": "85884c367051331b8a0675c45f412c83ecc435201c6a1c78509c96ea1ed72225"
    },
    {
      "path": "backend/src/learning-core/implementation/whole-paper-result-amount.ts",
      "sha256": "e6373e1be440158f00533319c06928c8577a812f5fd04470d5dc4057ed048e7f"
    },
    {
      "path": "backend/src/learning-core/implementation/whole-paper-safe-question-snapshot-identity.ts",
      "sha256": "58eeca15867b76f93a689bc5a4d39efbbb59107f71de7bb3aaeea60497215eb1"
    },
    {
      "path": "backend/src/learning-core/insight/adapters/in-memory/in-memory-learner-insight-store.ts",
      "sha256": "132895c64a12bb7f34ead7177183e728dc25c36a0473e3f694ff449310a77fd8"
    },
    {
      "path": "backend/src/learning-core/insight/adapters/nest/learning-evidence-insight-subscriber.ts",
      "sha256": "8c0e9e518a826400c65e20d53b6df7dc3afbc7730946cc84f401eceb6936d240"
    },
    {
      "path": "backend/src/learning-core/insight/adapters/prisma/prisma-learner-insight-store.ts",
      "sha256": "5a613994580c383e2142d1d90ac885ff3f298a76bf77f0a73d247156f499e2ac"
    },
    {
      "path": "backend/src/learning-core/insight/implementation/learner-insight-handler.ts",
      "sha256": "8f7d23ff81e333f006f77a9c0cf957be0a2a0a6bf83d40ffc9ebeb6503744120"
    },
    {
      "path": "backend/src/learning-core/insight/implementation/learner-insight-store.ts",
      "sha256": "eb9d8e27c5b3482b886a9af19b4a9a80a049efbf912879674a79e7cfdc9f2f27"
    },
    {
      "path": "backend/src/learning-core/insight/implementation/reduce-learner-insight.ts",
      "sha256": "7aa35adb9e79053aa77195a70367f1587a5dbba9a0d89480f9b4457293912172"
    },
    {
      "path": "backend/src/learning-core/insight/learner-insight.nest-module.ts",
      "sha256": "8889178634909e573bcdda912184b8cb1d9f37d74faefe633ffddb4a3e4f83d6"
    },
    {
      "path": "backend/src/learning-core/insight/public/v1/index.ts",
      "sha256": "cab3aa0de1fe4f1c05c7884ce5640e8b3bdc8c72cadffd2b31e40799173ace8c"
    },
    {
      "path": "backend/src/learning-core/insight/public/v1/learner-insight.interface.ts",
      "sha256": "0a327fedfe97a646bbe8238e6281671a951f2b66fe8c00270d7bbf8fbc3f4edf"
    },
    {
      "path": "backend/src/learning-core/insight/public/v1/tokens.ts",
      "sha256": "cc7ec78b423dff24086bbb0d3d7c024b858018e90539dff2c9ba31a3c1f8b8af"
    },
    {
      "path": "backend/src/learning-core/intervention/adapters/in-memory/in-memory-parent-task-summary-readers.ts",
      "sha256": "432517eaf2fa521543333ad7c08ae00091b8d4a3145bba72b49e1b6004eb4f95"
    },
    {
      "path": "backend/src/learning-core/intervention/adapters/in-memory/in-memory-spaced-retest-scheduler-processor.ts",
      "sha256": "f6d29397ff0033a2ad6d0c511562ad26cc552a6a8e5ff20db1eeda09999d5a68"
    },
    {
      "path": "backend/src/learning-core/intervention/adapters/in-memory/in-memory-teaching-review-snapshot-source.ts",
      "sha256": "8dad1cc3f5f7d168ad18e2e66f76b3249613c264b24586f5e1387ba626cec1ed"
    },
    {
      "path": "backend/src/learning-core/intervention/adapters/learning-task-scheduler-to-intervention.ts",
      "sha256": "019e425f2b368816bad416e3857d3451bd23abdbff53b8d5138d2a72a4dcc5a4"
    },
    {
      "path": "backend/src/learning-core/intervention/adapters/prisma/prisma-learning-round-task-source-resolver.ts",
      "sha256": "57d4cf59bc94756637f7daae483b820b66145a90e3155aa893923bff09921a5f"
    },
    {
      "path": "backend/src/learning-core/intervention/adapters/prisma/prisma-parent-task-summary-readers.ts",
      "sha256": "4170a650c9a058b18349b8dcd80ea8bd0ab27e17cf9af14a90fd6fd7e2a4e4ee"
    },
    {
      "path": "backend/src/learning-core/intervention/adapters/prisma/prisma-parent-teacher-feedback-notification-reader.ts",
      "sha256": "6df5ea6fd03700f2ab17d1a9629fab208d4565fc2ca2fe72a2234e2546d9ae5a"
    },
    {
      "path": "backend/src/learning-core/intervention/adapters/prisma/prisma-reinforcement-cycle-scheduler-processor.ts",
      "sha256": "a9093cbb74590d6ca85214307619f3f160a06661ddc5829dd6004f54620ed92f"
    },
    {
      "path": "backend/src/learning-core/intervention/adapters/prisma/prisma-spaced-retest-scheduler-processor.ts",
      "sha256": "ae2801f148a2d514cd424b874f2dd724c0d94f544f7fdb5c01da66559c1fb586"
    },
    {
      "path": "backend/src/learning-core/intervention/adapters/prisma/prisma-teaching-review-snapshot-source.ts",
      "sha256": "1991a1b1ad98996d48b2027c67fa1dd171f36935b9aad66ff5c32f7640424cc0"
    },
    {
      "path": "backend/src/learning-core/intervention/implementation/parent-teacher-feedback-notification-reader.ts",
      "sha256": "dc42cbd442893e98e4c2a7f115dbb52bb8b20fea4f8a45d5b5d015f98261840b"
    },
    {
      "path": "backend/src/learning-core/intervention/implementation/task-learning-round-source.ts",
      "sha256": "7bf8d2f3adb68c4d117a7c48ee241a871e1ba7681f40ef059b5fe9a43c9c2ce1"
    },
    {
      "path": "backend/src/learning-core/intervention/implementation/teaching-review-snapshot-source.ts",
      "sha256": "ebe0e8e6966dabdb3ac53241a6245131b5323336db45d698dd0f359f7dec8ef7"
    },
    {
      "path": "backend/src/learning-core/intervention/intervention.nest-module.ts",
      "sha256": "9c1c5b0674c8cd22533576d07e35feba7e38912bdaac017e4404277937ebd371"
    },
    {
      "path": "backend/src/learning-core/intervention/public/v1/index.ts",
      "sha256": "43539074f839f84c2faad9a0b7c79556a4ea99e3cc989917702813f2011f6a37"
    },
    {
      "path": "backend/src/learning-core/intervention/public/v1/parent-task-summary-readers.ts",
      "sha256": "9f80a3a614c092a4906d09e6a339a3f67bdfeb07074505cf011e85995bcdecb1"
    },
    {
      "path": "backend/src/learning-core/journey/adapters/in-memory-learner-course-journey-reader.ts",
      "sha256": "d9318364e9254f665177dc9c797c744f29f7a48b0998c4a8869e08faf8bc3da6"
    },
    {
      "path": "backend/src/learning-core/journey/adapters/prisma-learner-course-journey-reader.ts",
      "sha256": "c4a23474e89aa6f7b113c3760297b5ee9d5ec76013eff83907496c7ec3ae833c"
    },
    {
      "path": "backend/src/learning-core/journey/implementation/learner-course-browse-cursor.ts",
      "sha256": "a4ce905db0812d99c43c5114366df8cd209bcc3a74bf17dc27a3e6497b69c5e7"
    },
    {
      "path": "backend/src/learning-core/journey/implementation/learner-course-goal-source.ts",
      "sha256": "0f1f99807a4bbdc4014facdd55ff9e820a9964d54222a772ba8c730a60fd6c2c"
    },
    {
      "path": "backend/src/learning-core/journey/implementation/learner-course-journey-handler.ts",
      "sha256": "a7357b10b3621755731c5b47ce700b708c012f7de55abfa807bbb03cb6013dc5"
    },
    {
      "path": "backend/src/learning-core/journey/implementation/learner-course-journey-reader.ts",
      "sha256": "517d7976493ffab830cfe3995423b0ee3174f958e48cbab295a0a0dd5fa59c40"
    },
    {
      "path": "backend/src/learning-core/journey/learner-course-journey.nest-module.ts",
      "sha256": "2d11fe7eeb36a99f35d869ec7a09f72b58ac72383ad865aa0189b6a78364629a"
    },
    {
      "path": "backend/src/learning-core/journey/public/v1/index.ts",
      "sha256": "50c978fc347e4a536677b423d9c1262dbccbbe53bf710c2af5954df45e64b63d"
    },
    {
      "path": "backend/src/learning-core/journey/public/v1/learner-course-journey.interface.ts",
      "sha256": "a3ae2eb364cf6264469b07ac0f37111ea59fa0f895572c030cb3aad41f5c95b3"
    },
    {
      "path": "backend/src/learning-core/journey/public/v1/tokens.ts",
      "sha256": "62f25224bcf124d9e7f4c143ee3397c9f050fb4328ae3853e831dd8f6c41d5a8"
    },
    {
      "path": "backend/src/learning-core/learning-asset/learning-asset-cleanup-worker.ts",
      "sha256": "667b4649bce288772d8b98f3db6e10e336db245f93336eaa1b73736395fb680b"
    },
    {
      "path": "backend/src/learning-core/learning-asset/learning-asset-owner.ts",
      "sha256": "a37cbb34e1ef69a8ac5442c2cfa5f1322daf5681c311e351a38c51c5f2957c45"
    },
    {
      "path": "backend/src/learning-core/learning-asset/learning-asset.nest-module.ts",
      "sha256": "29f88e773c8a4eebc274a6a453ba0329cc87bbe4114d54c2e877ed0d48120f24"
    },
    {
      "path": "backend/src/learning-core/learning-asset/paper-intake-asset-owner.ts",
      "sha256": "3db3b9d6d1631cc69cdd6a1db9edc119fc7bfc9d78e51b2017a8202ec8791915"
    },
    {
      "path": "backend/src/learning-core/learning-asset/prisma-learning-asset-store.ts",
      "sha256": "e1f982865f68c033ad196fa0c9f4366df4e4d79b70e501de79bed73aaa443cc4"
    },
    {
      "path": "backend/src/learning-core/learning-asset/private-learning-asset-blob-store.ts",
      "sha256": "ffbb0c8d4af96035c8a298ec1c9392f9c4ba67dc0b523060bcf199240f23947b"
    },
    {
      "path": "backend/src/learning-core/learning-core.nest-module.ts",
      "sha256": "994ffa79751f2684f02b04a824128b9d5056f8badd0c7603d8fe7e40d986e145"
    },
    {
      "path": "backend/src/learning-core/learning-report/adapters/pi-report-client.ts",
      "sha256": "829c75c6bbc6bbc88050f162f5c54e18f52c7385a0387df664c18c875d45bb54"
    },
    {
      "path": "backend/src/learning-core/learning-report/adapters/prisma-report-store.ts",
      "sha256": "56e5b3c920a6317f374333237cd271a1c07d42143fd3e6d9cb6fddc4dbf2557a"
    },
    {
      "path": "backend/src/learning-core/learning-report/adapters/private-report-files.ts",
      "sha256": "2e9d01ae3612a46f1d17abd889dc7b13a42da96e2ba4a5776a0da458e0cf5595"
    },
    {
      "path": "backend/src/learning-core/learning-report/adapters/report-artifact-validator.ts",
      "sha256": "58b1299b3e4ce3868a7cb27b5be83d7b447a5f002cb3d61e5030301bdd033cd6"
    },
    {
      "path": "backend/src/learning-core/learning-report/adapters/report-docx-images.ts",
      "sha256": "1b66eadd3824bd0485de45388321c647bb5c5c50a5ea39d9d05b031197c158c8"
    },
    {
      "path": "backend/src/learning-core/learning-report/adapters/report-docx-writer.ts",
      "sha256": "2bf5aaa56ae89a5672521707599027b2578c9f70112f8b4622b1e9df105ce519"
    },
    {
      "path": "backend/src/learning-core/learning-report/implementation/report-candidate.ts",
      "sha256": "9e74164acd047c944e3932757c7627c89d0319be51d5c7d75fd8e7245b031683"
    },
    {
      "path": "backend/src/learning-core/learning-report/implementation/report-content.ts",
      "sha256": "a9c9d7373a1b562dc25713445ba422dc659c8f7c6e31d28b3217ed4fde564ea3"
    },
    {
      "path": "backend/src/learning-core/learning-report/implementation/report-generator.ts",
      "sha256": "f4ca21b13dc4fe74dff1eaccd6c4bbb4c233e4fd6763f8eec06816cba0023f0b"
    },
    {
      "path": "backend/src/learning-core/learning-report/implementation/report-layout.ts",
      "sha256": "e9a2e49f89614191945ddbbc21e9f83225098b5cd8ab04e4fd734f835d216bf2"
    },
    {
      "path": "backend/src/learning-core/learning-report/implementation/report-lifecycle.ts",
      "sha256": "1cb1c7e09dd116fb09bb990b142f07a391877ef914acf60e74e621cce87af8a0"
    },
    {
      "path": "backend/src/learning-core/learning-report/implementation/report-prompts.ts",
      "sha256": "bf261a98e0097bb21c7c65ee7c44393220d7d726d61aa7858ee3493acb34ed09"
    },
    {
      "path": "backend/src/learning-core/learning-report/implementation/report-service.ts",
      "sha256": "12dacd1be930c07301b8bc0b99d1bc35de20939f4f926c7781a52cb16598ab58"
    },
    {
      "path": "backend/src/learning-core/learning-report/implementation/report-source-reader.ts",
      "sha256": "7c4a2f7d1d45656de8dbec7761d81cb93da7bd3c442cd91a547f3db96da484ab"
    },
    {
      "path": "backend/src/learning-core/learning-report/implementation/report-worker.ts",
      "sha256": "0a3a341d8aeb31bf1711e3dbd8cab519ca96f5e893e75813f8921a927fd406b4"
    },
    {
      "path": "backend/src/learning-core/learning-report/learning-report.nest-module.ts",
      "sha256": "6ba78640e33787bf79c4cf9a9808d9d11bfe55ec8a969d661d60210d98f844af"
    },
    {
      "path": "backend/src/learning-core/learning-report/public/v1/learning-report.interface.ts",
      "sha256": "56b5e8c4acea7140bcc04fc1bf56d5033e575e71b67bc16e0fad084a44a7cb77"
    },
    {
      "path": "backend/src/learning-core/learning-report/public/v1/report-ports.ts",
      "sha256": "26068d1881c8bd0b7a295a4ed29fbb263aeca5af6ac1be42deca7130e30dc08c"
    },
    {
      "path": "backend/src/learning-core/paper-assessment-batch-intake.nest-module.ts",
      "sha256": "074ebf219a386a881ffc1ff4fb34c0cf728e4b61616bef8b53167a226cf4fafb"
    },
    {
      "path": "backend/src/learning-core/paper-assessment-batch-result.nest-module.ts",
      "sha256": "faecaec6dcd685b2d7abfd5df4012aa8d9a8aac885d9de647e8d5760d183d1ee"
    },
    {
      "path": "backend/src/learning-core/paper-assessment-batch.nest-module.ts",
      "sha256": "9b520b20e516e2208c9db35ce40f5ef3405beb7963d8632f698782e3907b6d48"
    },
    {
      "path": "backend/src/learning-core/parent-notification-feed/implementation/parent-notification-feed-handler.ts",
      "sha256": "bfa413c69c6849660e50a34a0f665a13aa529909258953971dcd8210c2ae6887"
    },
    {
      "path": "backend/src/learning-core/parent-notification-feed/parent-notification-feed.nest-module.ts",
      "sha256": "052227e81b1237595cf9a16270017c70b1f22876d9067392c9be5f58e98cae0f"
    },
    {
      "path": "backend/src/learning-core/parent-notification-feed/public/v1/index.ts",
      "sha256": "6421d7b88ce28a2b3a9877936af0daba09aab5a726974556e34c2df7715bfe60"
    },
    {
      "path": "backend/src/learning-core/parent-notification-feed/public/v1/parent-notification-feed.interface.ts",
      "sha256": "a9c2c4dd80962171e8ac6d694dc3ca841385fabefdabe6fe0fc019cfc0a17b38"
    },
    {
      "path": "backend/src/learning-core/parent-task-summary/implementation/parent-task-summary-handler.ts",
      "sha256": "eb13c6859cfb6b73d2da3201a1301757555d00242ee05ff26350210c4e3fa870"
    },
    {
      "path": "backend/src/learning-core/parent-task-summary/implementation/parent-task-summary-notification-reader.ts",
      "sha256": "2ae037ae870cfdbc331087613e90821183c35aeb66e4479701fc63db5bf70071"
    },
    {
      "path": "backend/src/learning-core/parent-task-summary/implementation/parent-task-summary-token-codec.ts",
      "sha256": "e4b62ec728f5fca11d75a2e278cb005d028df5df5befb2a649f0fcd4dc7a28e9"
    },
    {
      "path": "backend/src/learning-core/parent-task-summary/parent-task-summary.nest-module.ts",
      "sha256": "32ed23192f45ae50242ad5655c765fba1584d94c01991b27bdf0688b03c7b96e"
    },
    {
      "path": "backend/src/learning-core/parent-task-summary/public/v1/index.ts",
      "sha256": "0de7298c0b57c8f8d0520640779ad386a34df2c473f5ad13e39439bb2b47a8dc"
    },
    {
      "path": "backend/src/learning-core/parent-task-summary/public/v1/parent-task-summary.interface.ts",
      "sha256": "820ca517b805cb86d2acbd73d1b4c3fd1ad83778afcb5a74122492af4c61462e"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/in-memory-class-teaching-review-automation-cursor-store.ts",
      "sha256": "62d5c06c7177e5d36ec6e93a42a31eab23a13d04b1e1badd827b5c57b190d9e4"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/in-memory-class-teaching-review-job-store.ts",
      "sha256": "824800dabbbaa2d811aa8efc2c82ee5ee5dbced72d67f9744cc8e8451d620dfe"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/in-memory-class-teaching-review-refresh-intent-store.ts",
      "sha256": "2e06665e59f1c318a1499edb26624961745c71e3ff7acbecd27fc6f40479f84a"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/in-memory-class-teaching-review-teacher-notification-store.ts",
      "sha256": "04662b099984195cec14ad5b6834589a845d0bb3d748639863ca550e02118e93"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/in-memory-periodic-summary-store.ts",
      "sha256": "9c2cac6929bbf655f7253d77803277274f8d0c7bed02a16616429df4a5175159"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/in-memory-periodic-summary-student-notification-store.ts",
      "sha256": "61305624f568fed933fdfa5abc6a317e1b9da456d6527a2d193a9cc2c96f7265"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/nest/class-teaching-review-evidence-refresh-subscriber.ts",
      "sha256": "f57de4b150d17302af1701b3fed716cb0251977b1a99317c895fe7790bedbbdf"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/nest/class-teaching-review-teacher-notification-subscriber.ts",
      "sha256": "f3ee90381202d2485b9f6b96126d0ccf2028871ba6678ca655fe856c44bb3af1"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/nest/periodic-learning-summary-pump.ts",
      "sha256": "2852af60048e61d76303a1a8c28df4baf3eaa73ff8f809e15d689ef9b262f3e2"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/nest/periodic-summary-evidence-refresh-subscriber.ts",
      "sha256": "c64b86d0f30ba9c56bd9f3bca05fc59053a5cd39df89cc9748db58022a253ed7"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/nest/periodic-summary-student-notification-subscriber.ts",
      "sha256": "037a261de98ab249ec1bd10842d6b7b584be3188be332e5f7c9d2a26e394043f"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/prisma-class-teaching-review-automation-cursor-store.ts",
      "sha256": "c4e7534822bd5edb97b71c8c36135a6ce62e9dc880a6ab6bbbf13792424b25e3"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/prisma-class-teaching-review-job-store.ts",
      "sha256": "49be30e831666dd700597ecd6c087d7cbdc061543c5adcab511d2349590ead20"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/prisma-class-teaching-review-refresh-intent-store.ts",
      "sha256": "af7dd4cb5d230d7b6f9979a5a9157b03e3e55457e0a1273e4885ce2f069129b5"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/prisma-class-teaching-review-source.ts",
      "sha256": "5124ee444c4bc3076dfe405ab5971e6f8b2d90e4cdc611c86ce3fe313d92658a"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/prisma-class-teaching-review-teacher-notification-store.ts",
      "sha256": "9bc302c2fb716f9f26a11aca20ae1c974e58c5ae71de5b4445c3ec81717587cb"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/prisma-learner-automation-eligibility-source.ts",
      "sha256": "5c43829e901a87c34a987cad2a2a65f299d69c4aecadd73e0e35b6fddd372745"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/prisma-periodic-summary-parent-notification-source.ts",
      "sha256": "62f30667a9fc3add952834a8d40b54b31811942ad3ceabde5a8f5ad71347c05c"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/prisma-periodic-summary-store.ts",
      "sha256": "ff683f6004e37125eb4fc85a680de0c8f4c65839575a572e496c10d63e726b4d"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/prisma-periodic-summary-student-notification-store.ts",
      "sha256": "4c4e757e414b5ac697d6737dbdcdb3c97a73cf326f115984ab44888528a982b5"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/class-teaching-review-api.ts",
      "sha256": "2a9da83a4d0e0fb5f824eecb02e40458bf59b130feac2d6b10f6cb1e8059d41c"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/class-teaching-review-automation-cursor-store.ts",
      "sha256": "eb2131794ee632b4735547e7eb513f2dc53f9330bdf6bf78eea9377c346315ca"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/class-teaching-review-generated-event.ts",
      "sha256": "9bf3017113ab6640ee361735831c3d78e8a0a5de48b8bd6fa3bd9dcf36949726"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/class-teaching-review-handler.ts",
      "sha256": "5b8c2943cde5e578ca36b9f82db26f2eb6edfea4af9d45fd22b29acaa9ef38fc"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/class-teaching-review-job.ts",
      "sha256": "9cd32fc20651014078cdf66f7f506cec8e90178de6514771c4f43879feac7ddc"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/class-teaching-review-learner-input-source.ts",
      "sha256": "1b8d356ddbe934494ceee6fd92237d9d73bbd426330a4098c8f6e1c7d22e4faf"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/class-teaching-review-mode.ts",
      "sha256": "83cb9e7ca03e49693016c2b35fb4bd3fe4588aaeeb6466c735510813f678c6ee"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/class-teaching-review-reducer.ts",
      "sha256": "ccefc3f49d5ad346267561b80ea2142b0f3ca956c7617d9034f45de9053267ed"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/class-teaching-review-refresh-handler.ts",
      "sha256": "22ffb5436b64c246a9b180991315b2eedf42e2859932e1fe7440353bc4101892"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/class-teaching-review-refresh-intent.ts",
      "sha256": "68e275c5ee9e6ab74deccfacc35e9fe088bcabd9214279fca2a77e18561aae12"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/class-teaching-review-source.ts",
      "sha256": "900c0f22f459ecd53c0f30af6f2f5387df270e0c767029feed5dd74b5ca20c3e"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/class-teaching-review-teacher-notifications.ts",
      "sha256": "c87676000616240ea6366a8f9fdd16df04fe0af1b02b64909b3b276b62a5ad87"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/periodic-learning-summary-handler.ts",
      "sha256": "755fd6b6e91fc7824920cd22f567ae50f30857b256e3707a37a7dd5faecaf2bc"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/periodic-summary-generated-event.ts",
      "sha256": "5ce658a8018424eba7865bcfc5c7150ec289aa1761eb9def752653c62cc1f3b7"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/periodic-summary-parent-notification-reader.ts",
      "sha256": "34266a603b33b0b06c321d17f8135bd38b17378b54fc8a6dbffdcacc8a48f8d7"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/periodic-summary-ports.ts",
      "sha256": "ea87f2d63e6021c9fd1a393ee63dc849ed0920afdf3c88313fe3944b10c70b17"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/periodic-summary-reducer.ts",
      "sha256": "0b7598ab0e5b72cd9365e46d9ffcc5752bf5dbc1df390a7a5d1372abf1187739"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/periodic-summary-student-notifications.ts",
      "sha256": "255e982066d7828e46bd8e59abe786f22d45115458a0f10064c0c142fe2ec130"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/periodic-learning-summary.nest-module.ts",
      "sha256": "8bb19b81b9b6f5879de05066e3fad3e5988453e3f32969c0ffffa72910794523"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/public/v1/class-teaching-review-api.interface.ts",
      "sha256": "34dcd14b7f2500f48730794c1aa827d50717f355715ad28ffc06fe7ecbf6f972"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/public/v1/class-teaching-review-teacher-notification.interface.ts",
      "sha256": "cde3702dc865d2517e7f4626f107f80f171c0570ab9552b91e89e90f0dff1154"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/public/v1/class-teaching-review.interface.ts",
      "sha256": "10d200a0ed8f345c64e9d50b90d24384a3ef0a970e71a1af790533b3c93822c4"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/public/v1/index.ts",
      "sha256": "588d0f693205db05b15d4c727c1a4ceea253af10e44e9b3831b4edd31cede4cd"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/public/v1/parent-periodic-summary-notification-reader.interface.ts",
      "sha256": "a52108507ece01a7621c470db5079666ab2d0e2da049ba80f1f34e695904741b"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/public/v1/periodic-learning-summary.interface.ts",
      "sha256": "cbd5bee5702581179be35f59fa4687ebba4c38a4ed9e4588b59da0cc348a50bf"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/public/v1/student-periodic-summary-notification.interface.ts",
      "sha256": "0c4267832835e501c5cdfb42d0d93516e791c4f643f1482f2ac4af20b8faf0c4"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/public/v1/tokens.ts",
      "sha256": "82f09811be435f422647cf045e3bf0ce53db64dee945e8eb157fe767a5fecb1f"
    },
    {
      "path": "backend/src/learning-core/plan/adapters/in-memory/in-memory-learning-plan.ts",
      "sha256": "c406acfaf59791acc6cc00ee4ec1b0c54e4c0a20838337f2d0c31c8dcba431c9"
    },
    {
      "path": "backend/src/learning-core/plan/adapters/journey-plan-candidate.ts",
      "sha256": "1b8ed69927c4f36a16e1a1763bf50dd9760557c5671aabd503481f8e76155163"
    },
    {
      "path": "backend/src/learning-core/plan/adapters/nest/guardian-family-agreement-snapshot-janitor.ts",
      "sha256": "3dd0180f0fc709f7390fdd7b200a4c7f6492deb27b88d30e264fa0b079cd7535"
    },
    {
      "path": "backend/src/learning-core/plan/adapters/nest/learning-plan-evidence-subscriber.ts",
      "sha256": "d6ac424e8f756103242507df7739a7488c12328222779c00017f45cb1c5d441b"
    },
    {
      "path": "backend/src/learning-core/plan/adapters/prisma/prisma-insight-plan-candidate.ts",
      "sha256": "ea1ce786def1d9143ce0035eeff33eaf1cbe1ea36d8925a1e65bf18c6f3b8f71"
    },
    {
      "path": "backend/src/learning-core/plan/adapters/prisma/prisma-learning-plan-store.ts",
      "sha256": "0665c0b1f18f0a2e676f241b7606a96ac890a9654fbba89085854dad5f7be9f0"
    },
    {
      "path": "backend/src/learning-core/plan/adapters/prisma/prisma-student-choice-plan-candidate.ts",
      "sha256": "1ae2a5d1cb732dec639a0a2463eaee38591dddcf767759f4bf49fb9180a241e9"
    },
    {
      "path": "backend/src/learning-core/plan/adapters/prisma/prisma-task-plan-candidate.ts",
      "sha256": "b6062056b9b677a05ec7e77771ec87d1991c93e7f8d78e68f071078c24d68b32"
    },
    {
      "path": "backend/src/learning-core/plan/implementation/guardian-family-agreement-cursor.ts",
      "sha256": "6891b11697fe9466ddda38717622157f38b2ff2c51c2f77b9a4f2edf9d778a38"
    },
    {
      "path": "backend/src/learning-core/plan/implementation/guardian-family-agreement-item.ts",
      "sha256": "8ca9bcf8fe17a9c661af12032943ce95d3d6a2efcb389a3d413477e1c53bcbfe"
    },
    {
      "path": "backend/src/learning-core/plan/implementation/learning-calendar-policy-handler.ts",
      "sha256": "a1d587c810b9fd567543aa8ec019b4a6541ec3b2239100e94e86067180422971"
    },
    {
      "path": "backend/src/learning-core/plan/implementation/learning-plan-handler.ts",
      "sha256": "e6a18cee3287c0269a2bd1412fb85d0229ce841893ec3a1f000530c224f7079d"
    },
    {
      "path": "backend/src/learning-core/plan/implementation/learning-plan-ports.ts",
      "sha256": "0260ecc2a0a6aa46748a8eedbaa4e5be73fc5fb5275b3fbca8fe62697adf383d"
    },
    {
      "path": "backend/src/learning-core/plan/implementation/local-learning-date.ts",
      "sha256": "ea2ab3f789109eebece04157796c5e066466529b6124235188ee1c2e174de66b"
    },
    {
      "path": "backend/src/learning-core/plan/implementation/plan-priority.ts",
      "sha256": "456e849063a410e71efc81c730b2eef789125e0c6a7b169197a09ea9fee9ec3b"
    },
    {
      "path": "backend/src/learning-core/plan/learning-calendar-policy.nest-module.ts",
      "sha256": "47be84b6dac58daf86c0d8cd5fb280d7f7113912e16bc21d348c847bc125113a"
    },
    {
      "path": "backend/src/learning-core/plan/learning-plan.nest-module.ts",
      "sha256": "b4a2dfb855d96e3d2813e27f58a0cc917eab0d7ef3fa13d31a48c43da686a9a4"
    },
    {
      "path": "backend/src/learning-core/plan/public/v1/index.ts",
      "sha256": "9b1db90a20d11ad170e15d5bb256e1248e70f7f7e71dae89466489d2924d2963"
    },
    {
      "path": "backend/src/learning-core/plan/public/v1/learning-plan.interface.ts",
      "sha256": "f0f091971190d1ea848a63e27a510ebb8df7febbece0d4877d93a17a0a6184f9"
    },
    {
      "path": "backend/src/learning-core/plan/public/v1/plan-item-action.ts",
      "sha256": "dca70c2840c263c4d8237bddff87f56295175a705a8212ac19e8f80d73bc2695"
    },
    {
      "path": "backend/src/learning-core/plan/public/v1/tokens.ts",
      "sha256": "f5988adcef7fc25000fa24156e623ddf173f0e60b74e6f0302ca2889ebade7a5"
    },
    {
      "path": "backend/src/learning-core/ports/chat-completion.port.ts",
      "sha256": "518e64ddc74cb376dc7172e5c699094265216fd680c802c5c751c3bb896d52dc"
    },
    {
      "path": "backend/src/learning-core/ports/embedding.port.ts",
      "sha256": "0379b13fc3f7cb0a3466fe063076e243b1ee179981f94a906f5049bb685131a8"
    },
    {
      "path": "backend/src/learning-core/ports/speech-synthesis.port.ts",
      "sha256": "df257c90fa1a08bc20d0a7d3da8c552dd55f119f4499c95fc2fdbe022e14b2fd"
    },
    {
      "path": "backend/src/learning-core/ports/voice-transcription.port.ts",
      "sha256": "bc6498fd4857508696a1f5c13f21ec3936e36b5b9c1497d0ccab0d6e8361184c"
    },
    {
      "path": "backend/src/learning-core/progress/adapters/in-memory-learner-course-progress.ts",
      "sha256": "ddac7b7b9115d925ade24c9636ef9f9a74d1f0138b02ca7ae46c237cd4e42787"
    },
    {
      "path": "backend/src/learning-core/progress/adapters/prisma-learner-course-progress-processor.ts",
      "sha256": "74ecc55fd2af307ece48382d4f37dc1dd6a6bcce49d2eb96ab6d371bc7b39af3"
    },
    {
      "path": "backend/src/learning-core/progress/implementation/learner-course-progress-handler.ts",
      "sha256": "46d21fe1539d4ce8ec6ec25f5d5cbc07cd692fb934770ab4b44257a2a9c23c07"
    },
    {
      "path": "backend/src/learning-core/progress/implementation/learner-course-progress-processor.ts",
      "sha256": "ef6ea6d027ca9787a544bdeeb4882b5665dc5ae3e17af1d79dd454e5bcf7a16a"
    },
    {
      "path": "backend/src/learning-core/progress/learner-course-progress.nest-module.ts",
      "sha256": "09e2d56408ac9b271dde6e3ca535648732de22a5b071344a51d5a943a26ae129"
    },
    {
      "path": "backend/src/learning-core/progress/public/v1/index.ts",
      "sha256": "8899b3b39cf6d97d3a83547601064f8addd57262f14f5fbca373168827b840ca"
    },
    {
      "path": "backend/src/learning-core/progress/public/v1/learner-course-progress.interface.ts",
      "sha256": "8fbb207489fa679015e2469050c6a99f1bcddec156c5ca77856bedfcb75270b8"
    },
    {
      "path": "backend/src/learning-core/progress/public/v1/tokens.ts",
      "sha256": "2e79e1f1562c22475855b37c6df7029b164d70910ab1554b73a96e129d14f60e"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/in-memory/in-memory-learning-projection-freshness.ts",
      "sha256": "9d88a2308dc025c99a3ab3562ac0e69bb18959ca41a4ec05c6716c869748fc32"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/nest/learning-evidence-activity-index-subscriber.ts",
      "sha256": "56081608a499cdc19fd9c3159a992a19977b3bfb7e8c1a0cc32990dc4aa9dccd"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/prisma/prisma-guardian-learning-overview-source.ts",
      "sha256": "344198fce3536c13c7f2338a16a71d29ef4f94db869c079e2be13c501768a457"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/prisma/prisma-guardian-practice-report-source.ts",
      "sha256": "b6850f6ff3fb025b1fbdd7f0c27f23c2cf86dee225ed3e9978cb303e60cd0e2d"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/prisma/prisma-guardian-progress-report-source.ts",
      "sha256": "f1cb93909e7fa6fc9a41f353b3252b83358862ebbc91c662f9c58988037d0af7"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/prisma/prisma-guardian-wrong-question-summary-source.ts",
      "sha256": "212b5c3aafa797b07c70c7758e8ea080ae3e2d147aa6974cb4186d766c364da0"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/prisma/prisma-learner-activity-identity-store.ts",
      "sha256": "2634f707a0b9ca8e110f1f58b0163e1cfa68f9f68a8072e0359e615f5fbc6108"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/prisma/prisma-learner-dashboard-source.ts",
      "sha256": "dbb607d84f0636ae9408bd3d9770fa0b52df98a0a4bdf985bc27d3568e011460"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/prisma/prisma-learner-practice-source.ts",
      "sha256": "9eb6b88ec61bd44cf25e70d4e02194dea3d1f4405f00471e31bfd0b0ad06085e"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/prisma/prisma-learner-study-analysis-source.ts",
      "sha256": "391642335d87c67b9b0529f0f24f7f875ba8ed6f007bb03ac17acfe724b087d9"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/prisma/prisma-learner-sync-practice-source.ts",
      "sha256": "bbd9e5a833922faac0cceb258e9f5597d951e372f2727634bedc38c94d832ccd"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/prisma/prisma-learning-projection-freshness.ts",
      "sha256": "2f5b007c2343c2ef048ba27939bdded3acb6cb78aa98510da1d3beb2c240907a"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/prisma/prisma-periodic-learning-summary-source.ts",
      "sha256": "727c2f975eb90de76cb60ee052fc9cbb55b78b0e417ae0fe6a224552bb0ef1d8"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/prisma/prisma-teacher-class-course-progress-source.ts",
      "sha256": "60cba3b548f3e4040f7ae1818b832ed6192b5f89a99846e149dd01ad76e99dc9"
    },
    {
      "path": "backend/src/learning-core/projection/implementation/attention-center-cursor.ts",
      "sha256": "b3d5faf8e6079af52b8eadca0bc71f3a1305559a70846325e4385ba949b8f85d"
    },
    {
      "path": "backend/src/learning-core/projection/implementation/guardian-learning-overview-source.ts",
      "sha256": "c359619f297c126ee2b51689def4d24a168792742f7b675b29d92b6953d77f59"
    },
    {
      "path": "backend/src/learning-core/projection/implementation/guardian-report-period.ts",
      "sha256": "f36c5bc7f77e4e2a1bc58b8699c3bea83374e8f04dcdf2b1c0fe7b3a23917ff0"
    },
    {
      "path": "backend/src/learning-core/projection/implementation/guardian-wrong-question-summary-source.ts",
      "sha256": "b84fd5b5239c6309fff54d8d5c36dd780344065bcddb93bb623b7559529784c5"
    },
    {
      "path": "backend/src/learning-core/projection/implementation/learner-activity-timeline-source.ts",
      "sha256": "4ba57acc0ff0f576421244881cca8fd9505e4ce69b30688d3ab264232e5682b2"
    },
    {
      "path": "backend/src/learning-core/projection/implementation/learner-dashboard-source.ts",
      "sha256": "5c2df96368f0dd0851ea1562ba9bce0b4436d2d234aa3e184e3299edfca1e0b4"
    },
    {
      "path": "backend/src/learning-core/projection/implementation/learner-practice-source.ts",
      "sha256": "4ce8d490c6470f7bb729588b35060f9915518cc77e3a66e9f05c6e9a6c802447"
    },
    {
      "path": "backend/src/learning-core/projection/implementation/learner-study-analysis-source.ts",
      "sha256": "a207ff3fdf3a3053e4bb8580ec6c08cf26fd5bb01b0e9b0beb9407ffaf2940ca"
    },
    {
      "path": "backend/src/learning-core/projection/implementation/learner-sync-practice-source.ts",
      "sha256": "70330f9eb04b65d90a175bbdf567aec3ebe370c6c884faddb3cb32e0f4b79cb1"
    },
    {
      "path": "backend/src/learning-core/projection/implementation/learning-projection-freshness.ts",
      "sha256": "0891e0157af57f4564c8d9fbc105149dac3d048398db1a8016755cf29993683d"
    },
    {
      "path": "backend/src/learning-core/projection/implementation/learning-projection-handler.ts",
      "sha256": "be8a81d29c12031bb71ee7221e98c5289bdd0e67c4bbfc260ce89ce5df8a761f"
    },
    {
      "path": "backend/src/learning-core/projection/implementation/periodic-learning-summary-source.ts",
      "sha256": "24f1e564b9f0df277a7758667f05e3f4b447c28ca96b479a74454c0c93ae1d40"
    },
    {
      "path": "backend/src/learning-core/projection/implementation/teacher-class-course-progress-source.ts",
      "sha256": "8b3dec61844ddf800d32138bcde66ec880c2255b7389e71f0ea6b7ca40f4af33"
    },
    {
      "path": "backend/src/learning-core/projection/learning-projection.nest-module.ts",
      "sha256": "756c93e1ba4bb71a729664eaba46de05491ee0cec7c4196c3751b63d31e349f1"
    },
    {
      "path": "backend/src/learning-core/projection/public/v1/guardian-practice-report.ts",
      "sha256": "ac2207fb15bf02ec1fa3d75dee43508dbb026f5dda854cb771cd5e6a84332da4"
    },
    {
      "path": "backend/src/learning-core/projection/public/v1/guardian-progress-report.ts",
      "sha256": "e57fce511356956706bc79bea22a8b6bc3d60dc802a12f56b96b90688b9121d3"
    },
    {
      "path": "backend/src/learning-core/projection/public/v1/guardian-wrong-question-summary-projection.ts",
      "sha256": "eae30ff95950a7a2639c6e7f4fc622568796e0feef99ae564a4a3e70df4ff075"
    },
    {
      "path": "backend/src/learning-core/projection/public/v1/index.ts",
      "sha256": "cbaf19754653110c53b15fbcd4cd8286bc17c934b784c30dcf8fddb45f7f1d7f"
    },
    {
      "path": "backend/src/learning-core/projection/public/v1/learner-dashboard-projection.ts",
      "sha256": "7370cdbe27f80627318072025a774acebd8ec0830ec6ceb955d0c775017d744b"
    },
    {
      "path": "backend/src/learning-core/projection/public/v1/learner-practice-projection.ts",
      "sha256": "749742d6f3e6c9e9243d3be84f9ef5dff9c455b9e8034912578e711be821db47"
    },
    {
      "path": "backend/src/learning-core/projection/public/v1/learner-study-analysis-projection.ts",
      "sha256": "dabd8f552b717f76ce9855a8e7dd3e77616c94e3003161ddc7c33c7b06540c6e"
    },
    {
      "path": "backend/src/learning-core/projection/public/v1/learner-sync-practice-projection.ts",
      "sha256": "91aca4e1467904f6c7e905d8e8ca0c290625109b0d6c32b00cb65f221e615ed6"
    },
    {
      "path": "backend/src/learning-core/projection/public/v1/learning-projection.interface.ts",
      "sha256": "419bd66d61003eb8d363c2938c2d0e410c230c5b0c8a10f183c1a2712409b9e5"
    },
    {
      "path": "backend/src/learning-core/projection/public/v1/tokens.ts",
      "sha256": "05e853b317fb879b5dabdd2a1b57d0291b35a6b8cf50f718d32ccfd5ac0f73d2"
    },
    {
      "path": "backend/src/learning-core/public/tokens.ts",
      "sha256": "6814656305847c374fccfb8afb5a4a5e714c63381e5bbee3b4dde734a00b51c3"
    },
    {
      "path": "backend/src/learning-core/public/v1/errors.ts",
      "sha256": "52d38538a82cf54d810ce91bdac023aac3e625072097d98767ff58430b679fac"
    },
    {
      "path": "backend/src/learning-core/public/v1/index.ts",
      "sha256": "62b6fdd5f35d9ce6fb7460eff487b75fd970563cd50c29814c3c5340a4833bcc"
    },
    {
      "path": "backend/src/learning-core/public/v1/intervention.interface.ts",
      "sha256": "8d65fe44b22d59bdfa5f7773c1ec9af9908f3afefbb40a14a3b3bec5b890f59c"
    },
    {
      "path": "backend/src/learning-core/public/v1/learning-projects.ts",
      "sha256": "45351263f7fd39ccb70da9ad037c807d3f347b2f167140b5a218c88dbe1e686a"
    },
    {
      "path": "backend/src/learning-core/public/v1/learning-unit.interface.ts",
      "sha256": "76d06304faef2e996171440e3c61d5cb773e45362da7fdb439325e4c016662e7"
    },
    {
      "path": "backend/src/learning-core/reviewed-whole-paper.nest-module.ts",
      "sha256": "3c95469cdc996e95789f9204c651fd3cc3f4c77112319f4dc37f04fb9c1ea22d"
    },
    {
      "path": "backend/src/learning-core/round/adapters/prisma-learning-round-store.ts",
      "sha256": "6d1cfda0b8e5d6fe668c048fdc9940ae52c24862a5104d653607eabe24d9d279"
    },
    {
      "path": "backend/src/learning-core/round/implementation/coaching-policy.ts",
      "sha256": "eb1636c200cacb4532cd643ea2bf93cd463b4e2a5ecf3202550134e41cd7fb0f"
    },
    {
      "path": "backend/src/learning-core/round/implementation/goal-topic-matcher.ts",
      "sha256": "73585feed8306ffdc27e2941b51b0401815dabd3a83f48671e2d08e834f86285"
    },
    {
      "path": "backend/src/learning-core/round/implementation/learning-round-handler.ts",
      "sha256": "e2b10ce92f116e7bbf81f4084b18120f7b4014ef8f5821bd2d3ff2f4b8499d29"
    },
    {
      "path": "backend/src/learning-core/round/implementation/learning-round-stream-journal.ts",
      "sha256": "1aad4cd17c2762537f45b13edc534e4e4bfe8294acaabda81a7871b9b69630db"
    },
    {
      "path": "backend/src/learning-core/round/implementation/learning-round-stream-participant.ts",
      "sha256": "4b0ab834469dfba7f50ed51e04f1798f4d3d9097978086371a88ee22b439815d"
    },
    {
      "path": "backend/src/learning-core/round/learning-round.nest-module.ts",
      "sha256": "8b1cf4c594d6b7243f51b67a0b3bc7ef466950d1068013bb9df9ddeb92475bee"
    },
    {
      "path": "backend/src/learning-core/teacher-task/adapters/prisma-task-learning-context-resolver.ts",
      "sha256": "8735957b386d146604660217c74877bdc30c57b9a938caaab95054087ef85987"
    },
    {
      "path": "backend/src/learning-core/teacher-task/adapters/prisma-teacher-task-content-scope-validator.ts",
      "sha256": "76b5a30ffd4417f6fe0576584f7a66254f082954dab2d658ce5494d069f9033d"
    },
    {
      "path": "backend/src/learning-core/teacher-task/adapters/prisma-teacher-task-question-preview-store.ts",
      "sha256": "ea332ec5f85f58d603f43274d3b2d3944dfa76913e2733525e377505b238e77d"
    },
    {
      "path": "backend/src/learning-core/teacher-task/adapters/prisma-teacher-task-store.ts",
      "sha256": "d26a81f51d93897386b71ea6801067c37fab02d654353db46d0324a418ec9505"
    },
    {
      "path": "backend/src/learning-core/teacher-task/adapters/prisma-teacher-task-v2-processor.ts",
      "sha256": "75f3da3a2c5b97c79889743cb7282ae5daa57d7dd65901a1f551b6d2e5f18ebe"
    },
    {
      "path": "backend/src/learning-core/teacher-task/follow-up/in-memory-teacher-task-follow-up-engine.ts",
      "sha256": "de6835954987abfa464930743082f4bfb606703fef07f1be90e6eced533590fe"
    },
    {
      "path": "backend/src/learning-core/teacher-task/follow-up/prisma-teacher-task-follow-up-command-adapter.ts",
      "sha256": "c3ca4eb80777ac0c6a31bed769796b7ee3c9a9fb761e25362108ff8ca128b6bf"
    },
    {
      "path": "backend/src/learning-core/teacher-task/follow-up/teacher-task-follow-up-engine.ts",
      "sha256": "e3f5f5c60e94d62eed6e707f06ef1bb59b89cf2a89db8cd59e77f0ef3827357d"
    },
    {
      "path": "backend/src/learning-core/teacher-task/follow-up/teacher-task-follow-up-events-bridge.ts",
      "sha256": "429fe85556e7ab5e06506cb01201c8527bdfaf5fe7cd9976e01fcf7af5078324"
    },
    {
      "path": "backend/src/learning-core/teacher-task/implementation/teacher-intervention-v2-mode.ts",
      "sha256": "f9c146f593aed18bb47c5f0e36a90cd05fb914547e22d50a5319cbfd9f380b53"
    },
    {
      "path": "backend/src/learning-core/teacher-task/implementation/teacher-task-assignment-handler.ts",
      "sha256": "7e9bb5a99ce92746cd0cb502dedd3b3c73b13fec407eb373ff1f0ed7d0da4e21"
    },
    {
      "path": "backend/src/learning-core/teacher-task/implementation/teacher-task-capability-policy.ts",
      "sha256": "652ff5840353ae85b59b8d96b83ef27821cc64b2391d9d6ed7fbff219855dac9"
    },
    {
      "path": "backend/src/learning-core/teacher-task/implementation/teacher-task-publication-context.ts",
      "sha256": "6b9abfbd5fe97502b5d553f97f199e3927dd6df2f4f80db98cba3cf7c7852b5c"
    },
    {
      "path": "backend/src/learning-core/teacher-task/implementation/teacher-task-questions-handler.ts",
      "sha256": "33af4d0ad558002d86d9914fa95acba14f04d3fca6ff129d32cc2d1590ce8e53"
    },
    {
      "path": "backend/src/learning-core/teacher-task/public/v1/teacher-task-questions.ts",
      "sha256": "10f10e3df7c8780cdad217079fb6ddc16a2fc2f2bf53c490177859b85f90d039"
    },
    {
      "path": "backend/src/learning-core/teacher-task/teacher-task-questions.nest-module.ts",
      "sha256": "37c1c2c970e155bf1230a26e7b4f61520601aceb2a7371f3cb7346e70aa119e0"
    },
    {
      "path": "backend/src/learning-core/tutor-answer-identity.nest-module.ts",
      "sha256": "e93fe1dfa85eebd2aa887674ab2ce5d89306bb69f75e3dd4973ac5d8632a1c0e"
    },
    {
      "path": "backend/src/learning-core/tutor-quality/adapters/prisma-tutor-quality-feedback-store.ts",
      "sha256": "ff04459b627a7dc59e3464ae35563652cabb034c76d0b189bea42886a9101ac6"
    },
    {
      "path": "backend/src/learning-core/tutor-quality/adapters/tutor-quality-feedback-v2-compatibility.ts",
      "sha256": "c7750f1aa3003efe9bd0418575565b4e2d11fdf90f36441473808968ff6fe6cf"
    },
    {
      "path": "backend/src/learning-core/tutor-quality/implementation/tutor-feedback-review-access-policy.ts",
      "sha256": "95e26695bee21dfcb2d96dc5a5e647dae85b06ea164b529cafa4df8b1a6c5c8a"
    },
    {
      "path": "backend/src/learning-core/tutor-quality/implementation/tutor-quality-feedback-deletion-participant.ts",
      "sha256": "85e7fdd1b08502512fc088a4f05248f79e64c1d6f9172fe2b29a1846a639db0e"
    },
    {
      "path": "backend/src/learning-core/tutor-quality/implementation/tutor-quality-feedback-handler.ts",
      "sha256": "9bb01a6d78accbd9a378e0a061cf61dee109cbe16b5f6f814d10463c72e3d65d"
    },
    {
      "path": "backend/src/learning-core/tutor-quality/implementation/tutor-quality-feedback-sanitized-payload.ts",
      "sha256": "8fe89a618ff634a2b683573599c20a4d1f8e46c760e9179498c22c66f1e71aa9"
    },
    {
      "path": "backend/src/learning-core/tutor-quality/implementation/tutor-quality-feedback-snapshot-sanitizer.ts",
      "sha256": "67b071a2bfd63fdf890dfc319c96b21ff88fac1deb9bad3b7010108f4759512e"
    },
    {
      "path": "backend/src/learning-core/tutor-quality/implementation/tutor-quality-feedback-state-machine.ts",
      "sha256": "562ef0df25d07712ff2f4986db6dc5642ccab171fae3c9e35dd61c0b790c60d5"
    },
    {
      "path": "backend/src/learning-core/tutor-quality/public/tokens.ts",
      "sha256": "d2015fae7f4a8c8021c82f79793bdf255b54f4f3316cb12677d5581fc11712ef"
    },
    {
      "path": "backend/src/learning-core/tutor-quality/public/v1/index.ts",
      "sha256": "3a65112329f70329805b9fd8ebfc84c9bdc19d1034c953822fd143086881aa8a"
    },
    {
      "path": "backend/src/learning-core/tutor-quality/public/v1/tutor-quality-feedback.interface.ts",
      "sha256": "d07d29bc26a8f4487ea3dbd8399de4e80fae2acbc9a4b2f3722dc2b22254a901"
    },
    {
      "path": "backend/src/learning-core/tutor-quality/tutor-quality-feedback.nest-module.ts",
      "sha256": "94b627709adaff79bc6d860c469e8a4701a69615c7e224941a302aeae0180571"
    },
    {
      "path": "backend/src/learning-runtime/learning-runtime.nest-module.ts",
      "sha256": "858d30c371955d9e34d7bd21823b96686ec1e32ac85c1a045978dab04d26b52c"
    },
    {
      "path": "backend/src/learning-runtime/tools/backfill-wrong-question-ai-tags.ts",
      "sha256": "26a0265164f216d11caca7dc6290e00721c4ea815698a16c7fada4a4bbceaadb"
    },
    {
      "path": "backend/src/main.ts",
      "sha256": "9fd641b523753a0979440783947600c1dfc1fe440ef5d0f2f6e401d30f00853e"
    },
    {
      "path": "backend/src/mcp/mcp-business-data.service.ts",
      "sha256": "e2ea8d7086f8fd2be21dc61d3abe17b357d6002b8b4bfc339b1af0433565ba14"
    },
    {
      "path": "backend/src/mcp/mcp.module.ts",
      "sha256": "d7b98ac9e5a856389df9a44e100cf5532f1c6a05d8063f31fae8e0a5cb7e22c2"
    },
    {
      "path": "backend/src/ocr/ocr-pages.util.ts",
      "sha256": "d51ec696d38f247a9f0787beea6b3acab47b4af6e5218dbd51d242cbef06a5b8"
    },
    {
      "path": "backend/src/ocr/ocr.module.ts",
      "sha256": "2e0cd1b9e9f6447ca46500b75efb717005238dbbf17449a4ef57214575f4645a"
    },
    {
      "path": "backend/src/ocr/ocr.service.ts",
      "sha256": "702100c6f1ce2af3405f3311771af56720f37b0a14f0bc5d7400919721d1c434"
    },
    {
      "path": "backend/src/outline/golden-outline-candidate.ts",
      "sha256": "54a11b2ae77c10b6840109ff5399ae50b281dadc08d0023bbefd95a76c547994"
    },
    {
      "path": "backend/src/outline/golden-outline-validation.ts",
      "sha256": "bb85118a9ab3b8d598d58ec400fa5a24648a7cf4ccf45eb64d5d36cade8efd44"
    },
    {
      "path": "backend/src/outline/outline.module.ts",
      "sha256": "d3ac14c44fcb03bd905f708aaffd0abca134a2eb31185c6ca290299d173917f6"
    },
    {
      "path": "backend/src/outline/outline.service.ts",
      "sha256": "7dfee964b7b18cd7dd9bf7fc9aa67a93ad53121a1e4c7456d78cdd774be465dd"
    },
    {
      "path": "backend/src/parent/dto/parent-collaboration-reminder.dto.ts",
      "sha256": "84844111d37798886f17fb2d2a8e1920673b3080b73cd85df6adc4b1ebf3f9ae"
    },
    {
      "path": "backend/src/parent/dto/parent-notification-feed.dto.ts",
      "sha256": "fc4481d7cf2a34d9d9fd24c156176ef2f979e507e8bdff5860f9f872061a931a"
    },
    {
      "path": "backend/src/parent/parent-collaboration-reminder.controller.ts",
      "sha256": "0134b0c13a45f7ee831d02bf36a8cde2e7634601b21555afd3f9775ba69097fe"
    },
    {
      "path": "backend/src/parent/parent-guardian-relation-management.controller.ts",
      "sha256": "2aaa3a197a6813d95d37a9ccdbbc2415979f05a466b5b1879fea4906ee4cce8e"
    },
    {
      "path": "backend/src/parent/parent-learning-projection.controller.ts",
      "sha256": "cdb0b774614a8eae92d67781eb9cf440c89869e4bd98684ad76db7490707bd14"
    },
    {
      "path": "backend/src/parent/parent-learning-projection.nest-module.ts",
      "sha256": "20c9dd7e865c1b92b83b8cdd5e74ee8821f215fecb87a05cfda89afc6c7d7985"
    },
    {
      "path": "backend/src/parent/parent-notification-feed.controller.ts",
      "sha256": "7572b9b42cc2ddac67f49020f88acef95d19ee336b5409128a3c25f5737e3059"
    },
    {
      "path": "backend/src/parent/parent-report.controller.ts",
      "sha256": "debf029fcacc058919f699f7ab56918210e34a6cc093d9a0226e685fb9e0e45e"
    },
    {
      "path": "backend/src/parent/parent-self-account.controller.ts",
      "sha256": "7a2096610eefb5ae11de622310019d0cf7be06f73a9f1f7ab575cb01e41bb066"
    },
    {
      "path": "backend/src/parent/parent-task-summary.controller.ts",
      "sha256": "91a184beaab6b3cda1fcd059763f41a925d9bfc0d9435c6d5531f091d6439328"
    },
    {
      "path": "backend/src/parent/parent-teacher-task-history.controller.ts",
      "sha256": "e6bae70eeac946cec4756f80c25d51c38ea491e61ee76c07225c8acef792bef5"
    },
    {
      "path": "backend/src/permissions/permissions.controller.ts",
      "sha256": "98af6fa97a9334fc7bd72e94156d27e3f1237c1e5b842de02347e3896624eb23"
    },
    {
      "path": "backend/src/permissions/permissions.module.ts",
      "sha256": "7a581752bc04b0a7df1ef1287d5c477f3f6a2cdcae32c6a32eb02d2f62ebfe3b"
    },
    {
      "path": "backend/src/permissions/permissions.service.ts",
      "sha256": "b1e3f339b0a1b2630b939004f4cc53e7edcdcfe458fc2d8cba3c28da288cf6c5"
    },
    {
      "path": "backend/src/product-analytics/product-analytics.metrics.ts",
      "sha256": "a3970437cd2ef74f57e272179389ef84943e930912a72d2052808bd455017d93"
    },
    {
      "path": "backend/src/product-analytics/product-analytics.module.ts",
      "sha256": "1e43a28ba02ac78ffb46a43b3707b56909f96b425c8f16ac2690fc11771af11d"
    },
    {
      "path": "backend/src/product-analytics/product-analytics.service.ts",
      "sha256": "d0020b3d14944afe86ff8e6fb34322d7ad39bbfcd5f882c1e9e603df5ffb3aa6"
    },
    {
      "path": "backend/src/projects/dto/project.dto.ts",
      "sha256": "ac82a1d1754c894ef05b1a7fc4c02bc9fd4acd18d738b50cfd272aa0b37f4e43"
    },
    {
      "path": "backend/src/projects/projects.controller.ts",
      "sha256": "598b130f43495e748b915e3f77a1f689ae40f739c568ee12cdcbefa59e6a713c"
    },
    {
      "path": "backend/src/projects/projects.module.ts",
      "sha256": "bb41bac25d74bd8c2adb2a986c5b6fc824585e4f3f79c5bb0a380efdc26d1ca1"
    },
    {
      "path": "backend/src/projects/projects.service.ts",
      "sha256": "e5dce26ba7185dbf2c281d5c0daf89ad3f80d4294744d9ceee1cc358829b914e"
    },
    {
      "path": "backend/src/prompt-admin/dto/prompt.dto.ts",
      "sha256": "898132f5be16fd3319edc0ccad9472b42947d5ceef422b0edad959728e8788ea"
    },
    {
      "path": "backend/src/prompt-admin/prompt-admin.controller.ts",
      "sha256": "d57f23e16e53b3ce460405e6c71fcd86fb96649dd44208c23eb016bb337a78e7"
    },
    {
      "path": "backend/src/prompt-admin/prompt-admin.module.ts",
      "sha256": "0af111d1690d56e1da45af25ba0096ed8827b95016075beca924aaaa35319d34"
    },
    {
      "path": "backend/src/prompt-admin/prompt-admin.service.ts",
      "sha256": "031e6b6970aeee606c73160cab700062c966d99a5024bc778f083e9252db4a2b"
    },
    {
      "path": "backend/src/prompt-admin/public.ts",
      "sha256": "c614d99cc01ac360884b28eeae70dadfc51a49a9ac9359008a816cea607a2717"
    },
    {
      "path": "backend/src/rag/ai-coach-answer-context.ts",
      "sha256": "ebda4aa8853ba7329afc08c440c0ac4ce70fc2f0063e742e374d7a211f245ec2"
    },
    {
      "path": "backend/src/rag/ai-learning-coach.prompt.ts",
      "sha256": "565eee42200b457ae91fb4b9f812903402e70dac7274123ac4d6107d50e68ee8"
    },
    {
      "path": "backend/src/rag/coach-answer-feedback.ts",
      "sha256": "66a6e19c28d897532c488d5104bb7ce68687ef30051d436b3867d14072aedbb1"
    },
    {
      "path": "backend/src/rag/conversation-context.ts",
      "sha256": "2587e7ee60b4e72160fa0a3d5952e12ab307792b350ed38b0e1dc56322f203f5"
    },
    {
      "path": "backend/src/rag/embedding.service.ts",
      "sha256": "d8da9f8d229e7912a4f25ab84a4a569d5e93c51f88dab077d00c840115ee561d"
    },
    {
      "path": "backend/src/rag/llm.service.ts",
      "sha256": "3377a5dca13460687d2f2ab3ddcb039f7ef96de08a9b68f5d0faf9caaebb4840"
    },
    {
      "path": "backend/src/rag/rag.module.ts",
      "sha256": "479527fc6beff413cce52f5f8072350d3b9057dec1fc34dcf40809f498954d3f"
    },
    {
      "path": "backend/src/rag/retrieval.service.ts",
      "sha256": "d2f53ad84052e4a91c81745fa5682526f9f01aa3587681e95da36750da1248e6"
    },
    {
      "path": "backend/src/rag/source-citation.service.ts",
      "sha256": "48bad2a25c35b6a9bda8f498a61d06ff01f092a46cae5a5ebf4fb90b37664d69"
    },
    {
      "path": "backend/src/rag/teaching-presentation.prompt.ts",
      "sha256": "2bda865d6f2fa71dc19fcc843cec61f5e438f3b924b64d0420f03119b4e66551"
    },
    {
      "path": "backend/src/rag/voice-transcription.nest-module.ts",
      "sha256": "dd23a075442c8747b2ace039490bc621471afdecff70d4b82d36fe077454fa5b"
    },
    {
      "path": "backend/src/roles/dto/create-role.dto.ts",
      "sha256": "35941ddfeeae6be82e5e4d644702dc76b23d157d04033584013742f68e3f346b"
    },
    {
      "path": "backend/src/roles/roles.controller.ts",
      "sha256": "0a278aff0869d149b826c779a2b7b59d1bd4d6a256767ba60d405dc70641abbd"
    },
    {
      "path": "backend/src/roles/roles.module.ts",
      "sha256": "568e6af27e0b376d7896e8e41c50bf25a7c604e78011a339a54dfb743a70ecde"
    },
    {
      "path": "backend/src/roles/roles.service.ts",
      "sha256": "469463e55dce963a27ff929d030dfc7328b9bab78a359ae45f6d8b754fd06efc"
    },
    {
      "path": "backend/src/student-v2/content-supply-compatibility.ts",
      "sha256": "c7dda06a01ea4cdc9786608f4e91c945902ce700a8e70b1a5ea4a379973fa002"
    },
    {
      "path": "backend/src/student-v2/dto/student-v2.dto.ts",
      "sha256": "988a8176a20bb3b83b9053e8290f36677f33b7b6b04a576eaf43479ec2ddd8d6"
    },
    {
      "path": "backend/src/student-v2/student-v2.controller.ts",
      "sha256": "b556f782ff92464eaf62df47905dae33a0d7fe0549b686d07389c4975660aa7b"
    },
    {
      "path": "backend/src/student-v2/student-v2.module.ts",
      "sha256": "a4222d809c0f80d6ef3941f8f17f7ab6ab8f28c718ec9fcbff14d1f30ca0a419"
    },
    {
      "path": "backend/src/student-v2/student-v2.service.ts",
      "sha256": "ec4faebafefcb912da9ad337c1b48958ad4e3e71620e4c4243f53db3ce7e9db7"
    },
    {
      "path": "backend/src/student/ai-coach-client-latency.ts",
      "sha256": "de8345e5c5fd38d3e36a6095010b0c61147b477e5b29408baf2953e58b8bea64"
    },
    {
      "path": "backend/src/student/animation/english-unit1-catalog.ts",
      "sha256": "b6a0db78663bb01335455b29c325f23f6b4cf147a8724d572555cf492e81c97e"
    },
    {
      "path": "backend/src/student/animation/lesson-animation-progress.ts",
      "sha256": "241219670208bc8463e79d65e4cdc12de9e43008644876e9fecd17f3abd6dd01"
    },
    {
      "path": "backend/src/student/animation/lesson-animation.types.ts",
      "sha256": "c6a79b77d97c2fdadd019f0837b379f2c6a4b4b3001d864e935855d75bf83dae"
    },
    {
      "path": "backend/src/student/dto/chat-session.dto.ts",
      "sha256": "eca4c6d504d2653cb5d02858bb7067ec6ee4256b58803d7c1b090fedc8bd884e"
    },
    {
      "path": "backend/src/student/dto/learning-round.dto.ts",
      "sha256": "88ffcbe21ff3b96800bf27de87d05a073d16e880f1dc44c1ef26b1fc1b59f9da"
    },
    {
      "path": "backend/src/student/dto/periodic-learning-summary.dto.ts",
      "sha256": "9de7db04f431e0147b94dca4ad8eabe1407e8cbba0c3ecf1198299feffdc0f03"
    },
    {
      "path": "backend/src/student/dto/periodic-summary-student-notification.dto.ts",
      "sha256": "5650b5191f6461af91b28fdaac4d8b69c44dd8bce509e04334730d761cfafbbd"
    },
    {
      "path": "backend/src/student/dto/student-collaboration-reminder.dto.ts",
      "sha256": "1c652a8c4d9fcdae44561ce4cac2ed6678becdabdaf367ed3330f60cceb84359"
    },
    {
      "path": "backend/src/student/notebooks/student-notebooks.controller.ts",
      "sha256": "b9eb5441a80221ce49373a3513dc8465bb6f01528367efe27adf6d5b4d5ed586"
    },
    {
      "path": "backend/src/student/notebooks/student-notebooks.service.ts",
      "sha256": "1e88954e3ae0d94201b3b38d9197dbbf64a8b133c758b7806ebb01dcbac72310"
    },
    {
      "path": "backend/src/student/photo-study/photo-coaching.controller.ts",
      "sha256": "11d52410d5640e8e79e96b0548fe65cfcea26a5089cd6edd462b41417c3fa8d0"
    },
    {
      "path": "backend/src/student/photo-study/photo-collection.service.ts",
      "sha256": "df956867f3d99bc47dfc1ea8978d038f20d5623045ec2e9569a1f887f40d4bec"
    },
    {
      "path": "backend/src/student/photo-study/photo-recognition.service.ts",
      "sha256": "45796b1a851ad588d7f8d543acde5af22ec80b81384353e33a4771b812e48c9b"
    },
    {
      "path": "backend/src/student/photo-study/photo-reference.service.ts",
      "sha256": "05ef3211e01f81dbd12a3ddf114eb1cebb54fb8d20cd9fcfef590026a4aba09a"
    },
    {
      "path": "backend/src/student/photo-study/photo-regions.ts",
      "sha256": "8fc3d63ad59177bf5f7f5c46ebf6d70b7ae1e4d0f994800ee9d4526c7ebbeb77"
    },
    {
      "path": "backend/src/student/photo-study/photo-study.controller.ts",
      "sha256": "06085c3e6ac7ffceea4cf08b0bf1e95d7901f21487c3fedf857a8df6f1850e7b"
    },
    {
      "path": "backend/src/student/photo-study/photo-study.service.ts",
      "sha256": "75ce18782bfd0d20115a0c3ddbe583c02fd50ec0b1c3087947ec10169a187b96"
    },
    {
      "path": "backend/src/student/photo-study/photo-study.types.ts",
      "sha256": "0789a6798e24017aed8351d3d66b10fcb1701a085466373c8fe992dab696e9b6"
    },
    {
      "path": "backend/src/student/question-coaching/prisma-question-coaching.store.ts",
      "sha256": "354975b0bd49de6ec8dbfdbb29215bc28dab126aba5078cd416521e87c211c12"
    },
    {
      "path": "backend/src/student/question-coaching/question-coaching.service.ts",
      "sha256": "2d7c186e5668ec1b808c5308f7611ec2be04f716b4f42542210f4e8feb9834d8"
    },
    {
      "path": "backend/src/student/question-coaching/question-coaching.store.ts",
      "sha256": "38c7e8c919870758141607125c41be38c8563d2ef813ac9de495938154cba895"
    },
    {
      "path": "backend/src/student/read-aloud-audio-store.ts",
      "sha256": "225d2631d2fb0128270fc3c9939f3b17c4fa50c5b8c4437d7c522ba4d03c54b2"
    },
    {
      "path": "backend/src/student/source-file-integrity.ts",
      "sha256": "e297d350c380bd20a46a0ad857e841b58d9c23c152299e2f595e9305a326d5d3"
    },
    {
      "path": "backend/src/student/source-file-ticket.service.ts",
      "sha256": "6c1ece004ed78e08b0559e4f677ca81c68a6a837a90468d14766c04d13781b4c"
    },
    {
      "path": "backend/src/student/student-attention-center.controller.ts",
      "sha256": "6b6cf7c8aff3706bf4bee62cdc8b85fbbdedf4c6b21f6c0e15bec58f1dc67f89"
    },
    {
      "path": "backend/src/student/student-chat-session.service.ts",
      "sha256": "e5e64bed607f1cc7a5fcd6b15c7f54270b36c73636ebfa4acc3c5eee2b548755"
    },
    {
      "path": "backend/src/student/student-collaboration-reminder.controller.ts",
      "sha256": "71bcec47f0e7c9dc778a9d5b19c8db5474226ae288e565fe85c68226b282f0e0"
    },
    {
      "path": "backend/src/student/student-course-coach.controller.ts",
      "sha256": "f301725950e82f3f76d03ec612ff55a533cef8265eb69c91043af70a1d9276bf"
    },
    {
      "path": "backend/src/student/student-course-journey.controller.ts",
      "sha256": "b26b2a36b1ba1d64963c4b18753d9979b23abbf446a194cf562e2a80741a437b"
    },
    {
      "path": "backend/src/student/student-course-progress.controller.ts",
      "sha256": "b09bd93ace29e63fe8ad5c5da14c09ea7943b6beef3908c047d933e87921cb81"
    },
    {
      "path": "backend/src/student/student-greeting.ts",
      "sha256": "7822496ae9d4c00bc36ae23e7b312fb5202bcf82038e72bf3cb5e1e218ad61cb"
    },
    {
      "path": "backend/src/student/student-kb-access.ts",
      "sha256": "53feebf4b8a92c4f3b9f569316c44234f955a87bdf38d5bc1514448770aa1709"
    },
    {
      "path": "backend/src/student/student-knowledge-tags.ts",
      "sha256": "d26c023e06ca4fc6d44d00cc3d8e9ace32c65e7be8dd1db65093e6e5ee541dcc"
    },
    {
      "path": "backend/src/student/student-learning-assessment-question-bootstrap.service.ts",
      "sha256": "9f7ba31d4a4f76442fbffc2adf9820f4adb3f2e6edc92ed72d9c47d78cca3259"
    },
    {
      "path": "backend/src/student/student-learning-assessment.controller.ts",
      "sha256": "a4ed94c484d6bac3885c8cca16f84a597c5fc404587b2411303b32afd12fb4e1"
    },
    {
      "path": "backend/src/student/student-learning-coach-action.controller.ts",
      "sha256": "81876c6f66424459a9efd17ab9a1ba9d27263929a26dfc3127090a1693c94cac"
    },
    {
      "path": "backend/src/student/student-learning-material-catalog.controller.ts",
      "sha256": "232429ab87dea3fb490fcd5f35aec95c62788c61a9a79ea6fffe08e4c3d4e64f"
    },
    {
      "path": "backend/src/student/student-learning-projection.controller.ts",
      "sha256": "a24432aed1fad225115c768fb351891fdaec7bab47643806df4b0e8cf327cea3"
    },
    {
      "path": "backend/src/student/student-learning-projects.controller.ts",
      "sha256": "019345ad021c70fbdd313b14cae3dde9a8b44a8b4c387d464a6e0368effff017"
    },
    {
      "path": "backend/src/student/student-learning-round.controller.ts",
      "sha256": "dce2c72cbb71c8ecd14f6ec018a885693280c4e461873c05066cb8b750d8655b"
    },
    {
      "path": "backend/src/student/student-lesson-animation.controller.ts",
      "sha256": "97a9d4f5573a00957b1f41179f58b7e1a87c2b3a13e6ecdacf7fb419af89ad69"
    },
    {
      "path": "backend/src/student/student-lesson-animation.service.ts",
      "sha256": "911f3eade1bca34e4b820a27f8edd003409a23636738953161e1d943edb6a54b"
    },
    {
      "path": "backend/src/student/student-lesson-five-step-guided.service.ts",
      "sha256": "88078b66c779f59aeaa9bf793328b0f6694b9e3947d92fbe44c60e5b211d878f"
    },
    {
      "path": "backend/src/student/student-lesson-five-step.controller.ts",
      "sha256": "9600af0b5469cd8d368ca5ddb5c898361b5bcfa53f7b0f420d7ce3a1f1da8c4c"
    },
    {
      "path": "backend/src/student/student-lesson-five-step.tokens.ts",
      "sha256": "68a4c54bdcde27ab49d9ab16cb188361b25dac41ce10bfda91ba06e3d4cbc20b"
    },
    {
      "path": "backend/src/student/student-paper-assessment.controller.ts",
      "sha256": "c9d987830b171ff652b8064e3f4bdcb0a0981a048a1c79ba0c18cb97da86fcd6"
    },
    {
      "path": "backend/src/student/student-paper-upload.guard.ts",
      "sha256": "456b5b8c1b1e8139741be456eb1ea60459030558c1c531854c0d8b287c84e85e"
    },
    {
      "path": "backend/src/student/student-periodic-learning-summary.controller.ts",
      "sha256": "349888b663f01816f11e1e751a291d2bf449cce3e224da83c1fc67c9bb43e69c"
    },
    {
      "path": "backend/src/student/student-periodic-summary-notification.controller.ts",
      "sha256": "b131f20a6a78dc6a1954b371b8074e7ed165ab5f498207b03837d95de4cd79fb"
    },
    {
      "path": "backend/src/student/student-read-aloud.service.ts",
      "sha256": "862d580ac1e76b0a8ad0365beeb63bd9156348fd70690dd93962edec58949fde"
    },
    {
      "path": "backend/src/student/student-report-tool.ts",
      "sha256": "fe73e9749b5723d2072e163e7d496472428fa9bda0097f94b54fc1c8fb07efee"
    },
    {
      "path": "backend/src/student/student-report.controller.ts",
      "sha256": "bd0edbe555b214c768dc156e151b5f3a706358ce208124901fd342ee0620f38d"
    },
    {
      "path": "backend/src/student/student-self-account.controller.ts",
      "sha256": "6aa21b458424885043da432a02123ccc700299b2562e7a4b7c73013c53822fd5"
    },
    {
      "path": "backend/src/student/student-teacher-task-follow-up.controller.ts",
      "sha256": "913f0dc634c4c9a39789135382e4c3b62140c40e0923e3fb7e68f96b88f43413"
    },
    {
      "path": "backend/src/student/student-today-learning.controller.ts",
      "sha256": "9a48e40b6bf701403651b81c4245635b548c00a97bb824bca3f7640ba5512914"
    },
    {
      "path": "backend/src/student/student-uploaded-wrong-question.controller.ts",
      "sha256": "bc05959eadf212cf47d93d5f3deff4cb390d37a05175c80b47b6a5820cd1f143"
    },
    {
      "path": "backend/src/student/student-uploaded-wrong-question.service.ts",
      "sha256": "79da652b4b01b86923d32448c09016682f66dc8b3d4735d7e4d7411fed84a2d4"
    },
    {
      "path": "backend/src/student/student-voice-input.controller.ts",
      "sha256": "420b08d887fca166c3d6cf8eaee58612508511d1e3f19633fa8334aa83d1cd20"
    },
    {
      "path": "backend/src/student/student-voice-input.service.ts",
      "sha256": "3a18c035189257f9a6f5f5253f731cdf721a9c672255986f381aa4c3a40f8a56"
    },
    {
      "path": "backend/src/student/student-wrong-question-ai-analysis.service.ts",
      "sha256": "2963219931e6bbc82d29fe324b09abc228d9e590f05d09608449991f38a93e48"
    },
    {
      "path": "backend/src/student/student-wrong-question-book.controller.ts",
      "sha256": "617eb164a15b0acfe1f6100f350173cde4556ed2bfadf2ad1c5cc4ef76c97deb"
    },
    {
      "path": "backend/src/student/student-wrong-question-legacy-book.ts",
      "sha256": "6663ae2ed89a61dee33f7d4806e5ca169b6e7b9ebe88e1d8500c50cf656b6287"
    },
    {
      "path": "backend/src/student/student-wrong-question-legacy-mastery.controller.ts",
      "sha256": "3fa174f97340813e4b0f47d5ade1394a3c3fef3f03453b0d916eb2154033eab8"
    },
    {
      "path": "backend/src/student/student-wrong-question-legacy-mastery.ts",
      "sha256": "a97c86f2121fe5b7e15a207335961d2a86ade092ed6fb6911fcfdb811a4d47c8"
    },
    {
      "path": "backend/src/student/student-wrong-question-lifecycle.controller.ts",
      "sha256": "dcf3e8375fabecaaf9772e17fa736c6f4beb839c3b3df3ad504c8122ecfcebae"
    },
    {
      "path": "backend/src/student/student.controller.ts",
      "sha256": "421f5a75dcf8be891da34bfdf754e7a73361f39a2f4ddb361f4c59b0d2fabb5c"
    },
    {
      "path": "backend/src/student/student.module.ts",
      "sha256": "f3701958c5f78be8c6d192eb81e76abbabc9e33c57b07128ab2b2d92235a3f07"
    },
    {
      "path": "backend/src/student/student.service.ts",
      "sha256": "7e168ce583cc3d22e5e63a3cae5312eaf4f26cc06c458e0705076a273f90528b"
    },
    {
      "path": "backend/src/student/uploaded-wrong-question-knowledge-matcher.ts",
      "sha256": "00bd6761ae41ac396fad2d28903754af4c72583834dfc15f80c801caf880bbe0"
    },
    {
      "path": "backend/src/student/wrong-question-ai-errors.ts",
      "sha256": "74629c9a35bd864bbc99d9bcd3ca3d1362ecf95eefd149d7a09331a4c26bad90"
    },
    {
      "path": "backend/src/student/wrong-question-ai-request.ts",
      "sha256": "deb3c4f6fdc6d69388f69ff1e601a4ed08d4f8326b77911764dbc95e36dc27f2"
    },
    {
      "path": "backend/src/student/wrong-question-coach-instructions.ts",
      "sha256": "ae6a39177ffd86d5c28815a9850df42a75110c22ef0b6e1ca45e7822e41ec35d"
    },
    {
      "path": "backend/src/student/wrong-question-conversation.ts",
      "sha256": "7593cc5dc285840ac105b816bbd41e57f965278e8397b44ba239d6680a9d12c1"
    },
    {
      "path": "backend/src/student/wrong-question-dialogue-practice.ts",
      "sha256": "39708182039cc11f1b5256f23eb845b6f63eb5b70f1cf06913abe28042e62242"
    },
    {
      "path": "backend/src/student/wrong-question-latency.ts",
      "sha256": "06a41152a222dd4732320986c5737702df366ebd38ac35976bf3f7038234fbb8"
    },
    {
      "path": "backend/src/student/wrong-question-recognition-preview.ts",
      "sha256": "bf940effce40b80a62ac8d576a32288058b0fa5e5d7b38582e5c8ac3cfc6b60a"
    },
    {
      "path": "backend/src/student/wrong-question-source-image.ts",
      "sha256": "7a7d4c615e4c10f0ce4073131b1735abf2f7635bfb3af3e24e6c54e23a39b876"
    },
    {
      "path": "backend/src/student/wrong-question-teachback-assessment.ts",
      "sha256": "8399b0e3e7cee5ab3d1239c94e549a58daf6f289541f2edeba3f018369381e57"
    },
    {
      "path": "backend/src/student/wrong-question-teaching-response.ts",
      "sha256": "5605e691b127393c373bf437cfdded9fee5203d64204101b5e55fa2b104e1fb4"
    },
    {
      "path": "backend/src/subjects/dto/create-subject.dto.ts",
      "sha256": "4b96736745f03719dcf467102f4068b415b511eb4528028040977c36aed11bee"
    },
    {
      "path": "backend/src/subjects/subjects.controller.ts",
      "sha256": "5769d253ee29fd6a2a54d4c4e0c61863db39abd58a580ddb2368fe9e6d9e50ac"
    },
    {
      "path": "backend/src/subjects/subjects.module.ts",
      "sha256": "7d619a9a016ddcb6c0626415359f61f9fea0519c53dd7d38a5974d54e067598e"
    },
    {
      "path": "backend/src/subjects/subjects.service.ts",
      "sha256": "41d3c819465e6411dcef1fc484d6219a26a2fca36af647813906b335cbfb3ad8"
    },
    {
      "path": "backend/src/teacher/dto/teacher-assignable-learning-scope.dto.ts",
      "sha256": "c4208ebc681b03d47a4c90d76880c8065a772dd7fd89af465043b28fbf136663"
    },
    {
      "path": "backend/src/teacher/dto/teacher-collaboration-reminder.dto.ts",
      "sha256": "0663594d9fc948bf2e8415075a69ea4c71c7597c81b02dd5f75407bbf68f105c"
    },
    {
      "path": "backend/src/teacher/dto/teacher-task.dto.ts",
      "sha256": "bd21341675316e3486f2c8e03dbc66c5f900f0ca210d391db8c4a4f0ab913bc1"
    },
    {
      "path": "backend/src/teacher/teacher-assignable-learning-scope.controller.ts",
      "sha256": "1b3edf86723a1a19d7b66762cbe5bf7d55736755f30b09af9d90b8a130322e94"
    },
    {
      "path": "backend/src/teacher/teacher-class-course-progress.controller.ts",
      "sha256": "bafdde8df8f115e3b363983862214d8f0b527b6d92794a7a679441d9c372ceb7"
    },
    {
      "path": "backend/src/teacher/teacher-class-setup.controller.ts",
      "sha256": "17e45c450ce420a305ba97bd4b823ba3a4971a4b8e5a5327053b8c612987a692"
    },
    {
      "path": "backend/src/teacher/teacher-class-setup.service.ts",
      "sha256": "4096a51fe1fabf05c1d0655cd6dedb37bb1108ad205ec108c8bb1efcc6896d12"
    },
    {
      "path": "backend/src/teacher/teacher-class-teaching-review-notification.controller.ts",
      "sha256": "e1d9b4901cd2299838dbf9753de83dea31f2422c15bce5a2e1ce52ddb237711d"
    },
    {
      "path": "backend/src/teacher/teacher-class-teaching-review.controller.ts",
      "sha256": "7810075a91149c329d3dfc54233a2b74ae27830ae9e4f674a7baa3e237f3889f"
    },
    {
      "path": "backend/src/teacher/teacher-collaboration-reminder.controller.ts",
      "sha256": "d01c9b1e96b6b691f5510cd5db00eb930f96dbaa259b374ae51f3f8284701030"
    },
    {
      "path": "backend/src/teacher/teacher-learning-projection.controller.ts",
      "sha256": "1526af3e6d3d8f149b72df5108237cf108d316b2223c1a88b12885baa877a886"
    },
    {
      "path": "backend/src/teacher/teacher-learning-projection.nest-module.ts",
      "sha256": "653aafa60174cd047946d2a0f2ae4ba3ba89b13ac650cc3e6205818c110f793c"
    },
    {
      "path": "backend/src/teacher/teacher-paper-assessment.controller.ts",
      "sha256": "3f1db15a366dd1854f1109b5a4571738375c05199884c76558b528c801e246a6"
    },
    {
      "path": "backend/src/teacher/teacher-paper-upload.guard.ts",
      "sha256": "a6f21c777af0f5adc605dc76a25a3f017d7d24c1726688725b689bc8352908c8"
    },
    {
      "path": "backend/src/teacher/teacher-preparation-workspace.controller.ts",
      "sha256": "b3a6e3cc5cd9d80c50507738cf897f2ecd7b8cbf4a98838e7cba74a334f8324e"
    },
    {
      "path": "backend/src/teacher/teacher-question-authoring.controller.ts",
      "sha256": "fd7f4d6730998d08443f295ffcbb3c827a83451d25fef18f803a4696fb1e51f1"
    },
    {
      "path": "backend/src/teacher/teacher-task-v2.controller.ts",
      "sha256": "684507ae9095c99a01fdc38e751fbfb55bd38dcf765d1a4265c1b47b2cceb0ef"
    },
    {
      "path": "backend/src/teacher/teacher-teaching-review-job.controller.ts",
      "sha256": "29a8454653d2dcf6f0e7624da419575cea4de78e8e92291095c0cb54d804260e"
    },
    {
      "path": "backend/src/teacher/teacher-whole-paper-batch-ingress.ts",
      "sha256": "af096c85bf182a7c6e93bf08d9358aa2f1828830979ecbd2e354e3818e6fb06b"
    },
    {
      "path": "backend/src/teacher/teacher-whole-paper-batch-upload.guard.ts",
      "sha256": "d20df42e30d3a70457c3c428d1a40591476b9f13c109c0609daae2dc29c312cf"
    },
    {
      "path": "backend/src/test-center/test-center.ai.ts",
      "sha256": "c9e465a1759f0f283a7a350fd548d6bb0b38105fd3a71936f6f28ad44d5d7538"
    },
    {
      "path": "backend/src/test-center/test-center.controller.ts",
      "sha256": "c4b0ab249ea08a83f8520062462df4956c6b82bb2995b56437973053d8b2b9d4"
    },
    {
      "path": "backend/src/test-center/test-center.domain.ts",
      "sha256": "cffc1426fda7d1cf1df4665faeeacc5023ef07d20bc2e7ce2fd08014a2f55dad"
    },
    {
      "path": "backend/src/test-center/test-center.grading-worker.ts",
      "sha256": "d5b43787c16aef756792123f22d1af97ae9d9108ed4d11553ef125d3fd02ea37"
    },
    {
      "path": "backend/src/test-center/test-center.module.ts",
      "sha256": "0022956e3ea2fba1692d5213182c8727ca3aaca31d246a58e7eab4cb4e5d5b4f"
    },
    {
      "path": "backend/src/test-center/test-center.service.ts",
      "sha256": "61f0f929c0f2b9464b9a818d5fdc908eaa1344ded09e6c372720c814dccea962"
    },
    {
      "path": "backend/src/textbooks/dto/create-textbook.dto.ts",
      "sha256": "4d7702a201df8709d7869c67220217e9c44018e5c69f7597d607bde624513952"
    },
    {
      "path": "backend/src/textbooks/textbooks.controller.ts",
      "sha256": "a0054586c9912a1d02572ffa48a93680011caf27647ab0d3917371f0e45f1d18"
    },
    {
      "path": "backend/src/textbooks/textbooks.module.ts",
      "sha256": "db85ddf9a3711b500a628e9d602658ba811627f918b720257ab5f310eca8d6cf"
    },
    {
      "path": "backend/src/textbooks/textbooks.service.ts",
      "sha256": "d0c32df14a58c6798154ea42f83143f7a1e721c7cc93348e37ed39dac09e97c6"
    },
    {
      "path": "backend/src/users/dto/assign-roles.dto.ts",
      "sha256": "6df0016c6729e74ec087c6bb76c71fa79c3894d09726d3e0e0781d954c9bc81c"
    },
    {
      "path": "backend/src/users/dto/create-user.dto.ts",
      "sha256": "7d5a2218a4270b767cbced6d305731370be0c167c00bb2ac486354d9bdaba264"
    },
    {
      "path": "backend/src/users/users.controller.ts",
      "sha256": "b0836256982bf3b81b208bf953f6911b0de50c5deaccb2d48c83ba9f0b61d4fa"
    },
    {
      "path": "backend/src/users/users.module.ts",
      "sha256": "260125d80e0126505c1745a3c4caa41068a089b68b74f3af14230d1fe1cf3892"
    },
    {
      "path": "backend/src/users/users.service.ts",
      "sha256": "ab09ad57162c6a793030aff4eded58f270d3d804624649678f057fcae24a70f0"
    },
    {
      "path": "backend/src/vocabulary/ordered-vocabulary-source.ts",
      "sha256": "4c58fda5c7975015e9f01117fab857fd2dc2c3b41e0b2f8a48cfe3477f87536a"
    },
    {
      "path": "backend/src/vocabulary/source-data/grade7-upper.ordered.ts",
      "sha256": "5dedd1b69909faa31798ac5f98f544ec8fdd8ed5f6269a9a86627c6b45db1f48"
    },
    {
      "path": "backend/src/vocabulary/source-data/grade8-upper.ordered.ts",
      "sha256": "40dfe10d65b7ac79869284eab60201877cf4c165c225f6807074b780d18a8e85"
    },
    {
      "path": "backend/src/vocabulary/vocabulary-demo-seed.ts",
      "sha256": "dc056cc98d067a96db55f850d1032420cb5492fc1ca5096b1944e42558475d19"
    },
    {
      "path": "backend/src/vocabulary/vocabulary-evidence.ts",
      "sha256": "d497f9ec1d6bbfa5227fcee9fe78823407222cdadc7d88d618272e67407f50d9"
    },
    {
      "path": "backend/src/vocabulary/vocabulary-learning.controller.ts",
      "sha256": "c4341db5745ef31c07a335ec8d1d90ce8a564555936a0472677309ea7d0d6119"
    },
    {
      "path": "backend/src/vocabulary/vocabulary-learning.module.ts",
      "sha256": "0f03eda94364b723d072e0be02cc01ba880e80a70d9cb25fe0ee6d9e92b771d3"
    },
    {
      "path": "backend/src/vocabulary/vocabulary-learning.service.ts",
      "sha256": "61f533888d65bedd9107c3fcea40940e5fb3d39a2a83802eb051e5e05d425107"
    },
    {
      "path": "backend/src/vocabulary/vocabulary-progress.controller.ts",
      "sha256": "6b787282bc9b8e7b9c2ffc5b3eb4b968d6a3d29db40d2fc3f4bc03e9fdeb9431"
    },
    {
      "path": "backend/src/vocabulary/vocabulary-progress.service.ts",
      "sha256": "a2548138329aaac4d077c179861d9c53bbd01c6290d9a042aa4c81eabbb308ce"
    },
    {
      "path": "backend/src/vocabulary/vocabulary-review.ts",
      "sha256": "4a05bda0161669e9f6f81e932918696b7d169071f5f18fe54443ebbd82796a47"
    },
    {
      "path": "backend/src/vocabulary/vocabulary-scheduler.ts",
      "sha256": "10d17daab3ad6367bfacc5216aeb136612067f5ff750111c46f8073860bdb711"
    },
    {
      "path": "backend/src/vocabulary/vocabulary-study-content.ts",
      "sha256": "6803e5ea20995f5a2eb4ec944bd14cc49b656bf40ee6561fe47398b1c115d7e5"
    },
    {
      "path": "backend/src/wrong-question-intake/wrong-question-intake.interface.ts",
      "sha256": "0b00df090af7e5c437f54a7db0a503d3fd666c262c6e5c06dd91fa7c7ba92c28"
    },
    {
      "path": "backend/src/wrong-question-intake/wrong-question-intake.module.ts",
      "sha256": "440f9aed7b77bcbbfe4479150fb15f8259d6ca3c69ca5eb9263f8f925c35c0da"
    },
    {
      "path": "backend/src/wrong-question-intake/wrong-question-intake.service.ts",
      "sha256": "2f222e1a3d6790b1d01c1888dd3cdf9d9539c2c20717eaf6f5f6e54ebe754762"
    },
    {
      "path": "backend/tsconfig.build.json",
      "sha256": "3a016b4ee9713cd16295128bad42e6077e5ecd8c2ed225caa7d1e0e3f1c7f03f"
    },
    {
      "path": "backend/tsconfig.json",
      "sha256": "06821774360a8b6ccafb6f45aa7abafb83744ab2a1b67ca370d4f6a18efdfaf3"
    },
    {
      "path": "frontend/index.html",
      "sha256": "88960062f79a576f7be224b3997ece7f73a8611b8e4f868abcf6396b6bdff1c6"
    },
    {
      "path": "frontend/package.json",
      "sha256": "aa6afa53b7c0c0787aced7ff005a608bf2f6fdedc97903c45e6fb304ae11938a"
    },
    {
      "path": "frontend/public/acceptance/wrong-question-upload-fixture.png",
      "sha256": "f5c3c9ee9f3e1a882dff60e06636438c08c405583b3782703b04005324515670"
    },
    {
      "path": "frontend/public/icons/xiangyang-192.png",
      "sha256": "3fae85fca27f488d1ee8c673882f544de581bd0d995a57c0078b653dd1e68b65"
    },
    {
      "path": "frontend/public/icons/xiangyang-512.png",
      "sha256": "9a6f93086f47eeb47917129dd719e3744de5ae67754cc798db0a4e6ef92cf39d"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/media-manifest.json",
      "sha256": "a772277b10e6e1cc172ef5869fd3062143f566eeebc1b3c17feca1908f82dbc0"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-01-42056cd5.vtt",
      "sha256": "42056cd599c916e5b2a6ac44b0b08794b0632c7c3a2a6d9dec0d7ab50824bc6c"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-01-62a560e3.jpg",
      "sha256": "62a560e388d39c2c5cd2b23cac016253eac2c9e8db545987045dcc3c7acb0814"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-01-d355f10f.mp4",
      "sha256": "d355f10fc2941542ee34f9410ee192c26dfc30332ca30773116755d7af7cef3c"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-02-11b55fde.jpg",
      "sha256": "11b55fde0d84f9006a87b062d11fc6a55f2ccc40df663c8fc66bd538505cf535"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-02-4a56a98f.vtt",
      "sha256": "4a56a98fc7080c2aafab8cef935593de29caaea1bdc16712bb6f02af31f54e6e"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-02-645fc9b8.mp4",
      "sha256": "645fc9b8cbb26e8f02264f50abee0d9674000e2eb55972c453358c9685d739c4"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-03-2a08c4fd.mp4",
      "sha256": "2a08c4fd4af7b058c448f799785149afafd56c42f26d91ff57ef8aad40cb4533"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-03-565a203b.jpg",
      "sha256": "565a203b13dc0ef34912dfc41d3b5d01878d7547e5b61c490c4272b42b14eed3"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-03-6e83eada.vtt",
      "sha256": "6e83eada81b90874f24136e226aa4136e9b7ca7aa5ee5582f66ef12efea64061"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-04-55e38000.vtt",
      "sha256": "55e38000cff7d38e8128cf7010cf4c0d525167fb9d0c93442b2639250d741c97"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-04-93e9000e.jpg",
      "sha256": "93e9000e6bdedf83e0f07a5d6b5155ba4cd53a60d9fbbcac22946634b1794a02"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-04-d21d3b4d.mp4",
      "sha256": "d21d3b4d4a895ef2a214027f3afaf1f4205a058608e307ea4e39eb461fd06a68"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-05-0f79bc40.vtt",
      "sha256": "0f79bc401f7714f3614786e23ca10ddd9606af070ffa02dadf8867bc466bbf9a"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-05-bf63b9f8.jpg",
      "sha256": "bf63b9f8c9ebc1ce2c679e267b3d040e7351e0bf020606b4f3483b5e2ba65444"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-05-d53071e2.mp4",
      "sha256": "d53071e2a2a1ca27bc8d00c00193794d4abb8047ec4ae6de1ff0f849e319f640"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-06-387a7a9a.mp4",
      "sha256": "387a7a9ac4e3a491ba75f9b9e1bb17d29d3a172eacca1bda77311b24e062786d"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-06-bf7150da.vtt",
      "sha256": "bf7150da7673d856f19581a1b7f0e91e534736e8ce540a50647cc6c451d9e60c"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-06-dd33b20f.jpg",
      "sha256": "dd33b20f72140f13b4e235b911b35dffb03f654538d9b9bb453f7f80ad5b0bfb"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-07-56031952.vtt",
      "sha256": "56031952b65ff1c6788b885bad28e99fffe4c6568fb71336d89cb0498d975bb3"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-07-787f2651.jpg",
      "sha256": "787f26510e483d916b8489006ebec32e532e6d380c9ea27c556304d47e8ac909"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-07-e7d447af.mp4",
      "sha256": "e7d447afb167c262ac38d78e0d0279975a1a88daffb64063103a9be7867bba9e"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-08-0a511c5e.jpg",
      "sha256": "0a511c5e36532e70b92d1e0931d94bacf4ac11bfca9bd350c5b4e6e55cd0ab77"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-08-2f79d1aa.vtt",
      "sha256": "2f79d1aae24113bbd04db9839a7fc92ce7d8d44211aee9743c113ae6c0d71d77"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-08-bd1c12c0.mp4",
      "sha256": "bd1c12c0d8c88abb6fddf0d7328778efd5bb9d4f8e4f40f7e22e12b7d8cf963a"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-09-152c8abe.vtt",
      "sha256": "152c8abed85c6528a83e844d7fc17138761c0490f2b8a2ef27111e1bf6b0bb05"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-09-8e55295d.jpg",
      "sha256": "8e55295d0bdd769f783d4c29f33b707ee1c7cfd022a207a926b86fa87d45b9c4"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-09-c46783be.mp4",
      "sha256": "c46783be274f2f808b4e2d23414cd6737108b581f098f7e650a00bd19bd20e33"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-10-46c1115c.vtt",
      "sha256": "46c1115cf767179969755458972707741ec6a877feef4603935bf21c7ba32cd0"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-10-7fdb71d7.mp4",
      "sha256": "7fdb71d792d7c2fee5a108ba972c2ce4d7f7047713f36a9bef9f8f85c6676054"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-10-eddd1e80.jpg",
      "sha256": "eddd1e8031903bd9f89595bd268c522f2c6a4f4d2067355ae19d28e1a9273829"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-11-a01c309f.jpg",
      "sha256": "a01c309f92d299ae935bcdddab8264e3d67cef0ad73f16b80ed6e224e26be950"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-11-c6fe267b.vtt",
      "sha256": "c6fe267bb090e7b1a0e5c8d6d3c80813edf83d2d0c68266ffd7a051164b2317e"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-11-d6825409.mp4",
      "sha256": "d68254094e694d65cb15b8cf4badfc1c6bb0da09f6af4c67c1afbe527f4e577a"
    },
    {
      "path": "frontend/public/manifest.webmanifest",
      "sha256": "2c55294152e5a37ad52842f8fc6036a24bfa23b278c1df243f14a415a9449514"
    },
    {
      "path": "frontend/public/service-worker.js",
      "sha256": "c1bba8b76f2eb16ca7b23028645a1db5799d089e70bfdc09ed0b92b3c9851b07"
    },
    {
      "path": "frontend/public/test-center-preview/brand.png",
      "sha256": "4d46690628428f4fe151e0ffe640b40b20c08659bc90815349d6214e342250a5"
    },
    {
      "path": "frontend/public/test-center-preview/english-paper.svg",
      "sha256": "cd7864fb05b0661d782162cab37543e18cbe7fa47fc3bdef9d53377f3f2c3a6c"
    },
    {
      "path": "frontend/public/test-center-preview/math-paper.svg",
      "sha256": "e0a474f4e273c21a22619c2133942d1a241a4ea0d8fd3b63c7769404206ebecb"
    },
    {
      "path": "frontend/public/test-center-preview/triangle.svg",
      "sha256": "b744cac5d9e5246e28dcb03d1052c8aebcda633495a18d4aa9daae63bca2826e"
    },
    {
      "path": "frontend/src/api/collaboration-reminders.ts",
      "sha256": "47c4a7a42a90dd837cd571e03776395a3d1e1094c8ed326a1e2334d7824e1860"
    },
    {
      "path": "frontend/src/api/learner-course-journey.ts",
      "sha256": "2ef742942e7f9bbc1eaa8fef5f5f2112ef011798ae0d8ca984481c05be94383b"
    },
    {
      "path": "frontend/src/api/learning-activity.ts",
      "sha256": "587c79284bdedf54a7c8c199e1f5fed580e26b1b3a064eff07536d3783ad4051"
    },
    {
      "path": "frontend/src/api/learning-assessment.ts",
      "sha256": "48f4502f6cbc5c64dfad7e0a31607492caa767e96e24699e53fcc0d49dea63ee"
    },
    {
      "path": "frontend/src/api/learning-coach-action.ts",
      "sha256": "d9584d0b3eeca53c627bf632854feb552129a5b4216cc59aaf2ef778db1bc3fc"
    },
    {
      "path": "frontend/src/api/learning-insight.ts",
      "sha256": "eec45538ff0ed4337e339305d12107573b88192f42c3f912c87bd90c99e05073"
    },
    {
      "path": "frontend/src/api/learning-materials.ts",
      "sha256": "c697cff0982f302973e56d0e20b26202dff361a34793d5143db74b1f91a786ec"
    },
    {
      "path": "frontend/src/api/learning-plan.ts",
      "sha256": "bd5fb2f4cd5ea1adc8a5a15151d45b354c2cd47f96460629de75cc2cb2668ea0"
    },
    {
      "path": "frontend/src/api/learning-projects.ts",
      "sha256": "e7b52f25e24067a58b41ad7d850893896e78340133a390a9bd0b1529ea440c29"
    },
    {
      "path": "frontend/src/api/learning-report.ts",
      "sha256": "1ffa16d8215c8b7ed9894dd9be93e90aed3af1238369ca7e2814c4676c1fb5cb"
    },
    {
      "path": "frontend/src/api/lesson-animation.ts",
      "sha256": "9a5460803935efe15bf5fbee182b7d3758dd3ad0105eaadb1ce20d7842e515a4"
    },
    {
      "path": "frontend/src/api/lesson-five-step.ts",
      "sha256": "1a256a42714cdcd2ec772a3144e2f46bf81a9d8e0241643828f5cbd249962dcb"
    },
    {
      "path": "frontend/src/api/parent.ts",
      "sha256": "67c1693bb5b5a89e40e31894e62f8f51dad7d6bc16cd7c390cba8c618fd52399"
    },
    {
      "path": "frontend/src/api/photo-study.ts",
      "sha256": "f591696afc4fe79604597f4af7dcf81a082776747c6d4d1713f34c04d85ba1ee"
    },
    {
      "path": "frontend/src/api/request.ts",
      "sha256": "77ea5d4ed6c271aa3dc2bc9250fc431548012be5853c33f82adc291237259362"
    },
    {
      "path": "frontend/src/api/student.ts",
      "sha256": "85094b2bc72f5746fde7e1793cffbe1676e79dd3b90a0b541bcc9af9de0c214d"
    },
    {
      "path": "frontend/src/api/teacher-paper-assessment-batches.ts",
      "sha256": "d75cbf2d29e4757d02702da6655dab93bcb1fc8ec179e6ed76160473777fbe85"
    },
    {
      "path": "frontend/src/api/teacher-paper-assessment.ts",
      "sha256": "d7c5234df1f0184750e088e08ff7108e83b3e6f92266047502c09dcb46435256"
    },
    {
      "path": "frontend/src/api/teacher-question-authoring.ts",
      "sha256": "e47d41a43799e7d56b1a6ddcbb8c5c6c57519f38a43bd1883c0b5459e6a5e137"
    },
    {
      "path": "frontend/src/api/teacher-question-markdown-import.ts",
      "sha256": "4c30acaf515d8c70e53992610366d45acebf5a1e4577308fc1466b29d7d14a87"
    },
    {
      "path": "frontend/src/api/teacher-task-v2.ts",
      "sha256": "47883e34102ec6e2170438316110788aa60f8995b50458cd1995b8d4fa5bb7e2"
    },
    {
      "path": "frontend/src/api/teaching-reviews.ts",
      "sha256": "0f13c157abad389ed62cd6cc925507c3165132bfe2b0134e67d229afc9d5bb4a"
    },
    {
      "path": "frontend/src/api/test-center.ts",
      "sha256": "d7ce027a22fde1bc388daca4d4a9ab8ee4b6684f7afc2a01e0684734a3004a72"
    },
    {
      "path": "frontend/src/App.vue",
      "sha256": "077ad3492d6f58804302a36e38655b5998a9c86b54381dda9add82bc933dd128"
    },
    {
      "path": "frontend/src/assets/brand/auth-roles-v2.png",
      "sha256": "fb0bb7d2ba05fdd905e7170f68cf60445e343e4291a7b91c057ca4529aec98a0"
    },
    {
      "path": "frontend/src/assets/brand/garden-leaves.svg",
      "sha256": "d9dd8d4838016a9422aa9487f4a043794162b813150298460d0c00c844ec3ea8"
    },
    {
      "path": "frontend/src/assets/brand/hero-meadow.png",
      "sha256": "d557427709b47f72843ceb6c8735c28e498e5ab8404c7465531678a2ffc7022f"
    },
    {
      "path": "frontend/src/assets/brand/hero-sunrise-detail-v3.png",
      "sha256": "58be8c977ee9bf698e974f232a240050ebd02c391395f546d5df4a9c700aa4d3"
    },
    {
      "path": "frontend/src/assets/brand/hero-sunrise-enhanced-4k.png",
      "sha256": "10c6e888553a7543eb14f1db62dc0d1cd081cad426666bde99a29f0c5e653f7e"
    },
    {
      "path": "frontend/src/assets/brand/hero-sunrise-enhanced-4k.webp",
      "sha256": "ce4356417239021f84b7dcac7e64cabfa400334ff07ac7b96c970a482393eac0"
    },
    {
      "path": "frontend/src/assets/brand/hero-sunrise-v2.png",
      "sha256": "e0590f966db9a0ba361737a83ae6d33f8ec51a621e449ef2043134f188651114"
    },
    {
      "path": "frontend/src/assets/brand/homepage-ref.png",
      "sha256": "591a644d8fee7556638b1bf03b67506c22067c30a7d4c32dd4a8da894098ad0e"
    },
    {
      "path": "frontend/src/assets/brand/logo-mark.png",
      "sha256": "4d46690628428f4fe151e0ffe640b40b20c08659bc90815349d6214e342250a5"
    },
    {
      "path": "frontend/src/assets/brand/logo.png",
      "sha256": "46cc30673a81cc03f3f85bcc290b0c9f285c845dbf32fc5ddb7d6c2dfbf3ab8f"
    },
    {
      "path": "frontend/src/assets/styles/global.scss",
      "sha256": "9fb70e355e51fdda38a699e592f03dde7424a9155ef1013b8cde5ab9312c609a"
    },
    {
      "path": "frontend/src/assets/styles/index.scss",
      "sha256": "7b9e8afe61d5ec122a5c645db29c6c3b1ca20163a1dc5f5f77e6e5be1991ac23"
    },
    {
      "path": "frontend/src/assets/styles/reset.scss",
      "sha256": "3a9f6f66ae7189b5da52e886ce2007a27bb14bc793fa4abd930b02f463b38210"
    },
    {
      "path": "frontend/src/assets/styles/student-garden-learning.scss",
      "sha256": "102bb61d1fa0a7890451aaf210f142a63642fca69c1a5aae35e7c49849467fdb"
    },
    {
      "path": "frontend/src/assets/styles/student-garden.scss",
      "sha256": "42afd4186d380fee5e480dec64b6e4baec109171a021c2f80315d4ca103831ee"
    },
    {
      "path": "frontend/src/assets/styles/student-meadow.scss",
      "sha256": "5f6c8998b0c9faf4ba1215f1870165450ff8f6fbbac4d9b968aba6584cdbb1a6"
    },
    {
      "path": "frontend/src/assets/styles/student-sage.scss",
      "sha256": "87dc00809383de96808ce9a24e982d17f431abc2fba60c5049a1f08aab5f4db8"
    },
    {
      "path": "frontend/src/assets/styles/variables.scss",
      "sha256": "83b9f4853988e39c8a86ee7cd27a4aaec3c94b0a4952a0c12009df528c74b1e4"
    },
    {
      "path": "frontend/src/components/BrandLogo.vue",
      "sha256": "f0f4f8aa2407ecdbaa68648541a5111b9cc01b4645d623f1427e16fd15e06cd7"
    },
    {
      "path": "frontend/src/components/GrowthFeedback.vue",
      "sha256": "6bcf30aa9d42467967694532f006c69f05308d3392e0cc02326f439e0a24a812"
    },
    {
      "path": "frontend/src/components/InstallShortcutEntry.vue",
      "sha256": "3479522f001cd1ce66b3eadc22f7bf876072bedfec02e995df1e05f79f1bd686"
    },
    {
      "path": "frontend/src/components/InstallShortcutPrompt.vue",
      "sha256": "0e8948ef175061666a66a943a608c9e484f3b3b5408e1a6aa8716779c25672ca"
    },
    {
      "path": "frontend/src/components/learning-report/LearningReportAttachment.vue",
      "sha256": "fb15cfd6a05612e38c1682b91340c62d5e81728395e74ac747232d759123335b"
    },
    {
      "path": "frontend/src/components/learning-report/LearningReportContent.vue",
      "sha256": "5cb472a96e7f9258c125a295b3343106fa119ec73fa43077c3e79f797fa4ffa1"
    },
    {
      "path": "frontend/src/components/LearningInsightCard.vue",
      "sha256": "fd688268695948d9d5a71d9e398a38d64694267e3bb9ebe179aa82006067c89c"
    },
    {
      "path": "frontend/src/components/MobileBottomNavigation.vue",
      "sha256": "95f843e65dd5b25909a194bb2646c742a8ec92fb102b995fa4090da74e28e85e"
    },
    {
      "path": "frontend/src/components/PageHeader.vue",
      "sha256": "78da996aa58c5760b5ef01b1103e8ddf154bb186a362296f6a098a4cb0a48bb7"
    },
    {
      "path": "frontend/src/components/photo-study/PhotoBatchReview.vue",
      "sha256": "09dc331c0a6c85917a7bc97708e827663f83a3208954a46c2bee4dcbfdefc5b3"
    },
    {
      "path": "frontend/src/components/photo-study/PhotoCamera.vue",
      "sha256": "99b3792f1b7817216b7d582d5c739d3cd0f594cc83fd14e948041657d3ddc331"
    },
    {
      "path": "frontend/src/components/photo-study/PhotoCameraCrop.vue",
      "sha256": "128692f48bb0f06b5a3e5e33cb9d648b2ce5ab78c9f3d78b34e035d7f76c97ee"
    },
    {
      "path": "frontend/src/components/photo-study/PhotoRegionPicker.vue",
      "sha256": "aac5e91b245b0b76cdcf4bbdb7cc12c847dcc9049794ca1f9046541bc89953ed"
    },
    {
      "path": "frontend/src/components/ReadAloudOptions.vue",
      "sha256": "3ce89ffc2d0cf96a001dd64449fc638aec6d55290773951807f87c3ab30c4b17"
    },
    {
      "path": "frontend/src/components/README.md",
      "sha256": "8902a7b58d5fc929eea378559fa9c9fec08e78b26d85b9b9a19f04a15f1b3b0a"
    },
    {
      "path": "frontend/src/components/student/AssessmentAnswerCard.vue",
      "sha256": "c0c4d2077502c29d00a74d9f2b0d5db2110562dd024bc82ed27d0a5fed320d0c"
    },
    {
      "path": "frontend/src/components/student/CoachAnswerOptions.vue",
      "sha256": "5147634b3ae98fcdbddf4623712f1df3eb0aecbd27b3227d76488ab31ea4ca40"
    },
    {
      "path": "frontend/src/components/student/LearningAssessmentWorkspace.vue",
      "sha256": "fa6432d572112b3737d4eebe1decc7cd0125b0d356133c90bd387a62bbe5ca93"
    },
    {
      "path": "frontend/src/components/StudentCard.vue",
      "sha256": "775f01c76ba01a3cbc8c6f7974858a970d7fdecd22ac4134647fa36b0c5f3c7b"
    },
    {
      "path": "frontend/src/components/StudentCollaborationReminderCard.vue",
      "sha256": "bec6b9c23c453042a5e46fe825b6de16e6d62b3db10d22ce1bd49b1aca7deffc"
    },
    {
      "path": "frontend/src/components/StudentFamilyAgreements.vue",
      "sha256": "2e7509b4f0a17d96da97c9e73578f8340c5234ccd9cd0a27377c033f022bf2b3"
    },
    {
      "path": "frontend/src/components/StudentLearningOverview.vue",
      "sha256": "5839bc19d53698fe21848bc5461f78ceb3df89f73276b9d1d4b9d96dc3afa5f3"
    },
    {
      "path": "frontend/src/components/StudentLearningReminders.vue",
      "sha256": "9bf6e02170ce445997f95eb7484e63672f305a4442c7b30127b802be26ffda90"
    },
    {
      "path": "frontend/src/components/StudentPageHeader.vue",
      "sha256": "b362b76a7e01fe2075bd643297d8a6a791c11deee69d164738eab0660697271a"
    },
    {
      "path": "frontend/src/components/StudentProfileDrawer.vue",
      "sha256": "22c8f50dd6dbd38c4049a7d00f7765a04974c36cf1dcf82e31482edafa936f60"
    },
    {
      "path": "frontend/src/components/test-center/CropSelection.vue",
      "sha256": "0aa8358dcfb180a3c2459b5be6fc1071bc849bd49fa74290c5ab7dbba835db7f"
    },
    {
      "path": "frontend/src/components/test-center/PreviewNotice.vue",
      "sha256": "55effb1433e6f3a47d92f2c0d3d5c38dfa1493179e651a923b94a8f48e3465f3"
    },
    {
      "path": "frontend/src/components/test-center/PrivateAsset.vue",
      "sha256": "916a81993945d7f61a659bbf9cfaff36f54561100a26700d5f6d80612b0204b3"
    },
    {
      "path": "frontend/src/components/test-center/TestDialog.vue",
      "sha256": "ac79866f209bf5ca2c881c0638eaefd92ffbd5325660b1fcc880c274de9fc2d1"
    },
    {
      "path": "frontend/src/components/TodayLearningSection.vue",
      "sha256": "c0a0129f73f5f44e4c50750368a84b6bd04742a1705cc16149aca85b25c7a2d6"
    },
    {
      "path": "frontend/src/components/VocabularyProgressMap.vue",
      "sha256": "fd498513193f78517c1479536b8bc0f12508f8e5c7863fb42b046c7080ef604e"
    },
    {
      "path": "frontend/src/components/VocabularyWeakEntry.vue",
      "sha256": "ddd6e86bec5b3b81f7e1d3c40cae5bd4d9dfe7bae2e5c5bd1656022188044c7f"
    },
    {
      "path": "frontend/src/components/VoiceInputAvailability.vue",
      "sha256": "df84c956c261ee1e5f393ab809de6eee7a08f6553652213146c368e21c4dc60a"
    },
    {
      "path": "frontend/src/components/VoiceRecordingFeedback.vue",
      "sha256": "4b65b8aff2d4024c95376d60c0c664dc68b779839fbc911f54bc83a3ca4045b5"
    },
    {
      "path": "frontend/src/composables/useEnglishReadAloud.ts",
      "sha256": "0a25879d0959f0043ca82b5f26a0167cfe6ec3a110c585c3cdf1732666cd4d9f"
    },
    {
      "path": "frontend/src/composables/useLearningCoach.ts",
      "sha256": "da7a3cbf28a387ec16ab47324ca5450ae91fb0daffe7c8402125ab32a784006e"
    },
    {
      "path": "frontend/src/composables/useLessonAnimation.ts",
      "sha256": "c4e3f861af3a9a611a8eb911db4e9c6423bf126e94f0ffba1569a61e4ee9d892"
    },
    {
      "path": "frontend/src/composables/useNavigationReset.ts",
      "sha256": "f90cc58cce61ff1b0c469eca0c2b9a8656034e1f25078964c0ed89108ecd02a8"
    },
    {
      "path": "frontend/src/composables/usePhotoCamera.ts",
      "sha256": "cc50afed060d90c6d416297f26d2dbdb1b48cfcff8968fc7a5ef73ce0953757f"
    },
    {
      "path": "frontend/src/composables/useRequestElapsed.ts",
      "sha256": "6b2c301c622c0fcf99ff9032361f809849986a2f46da420120b65d39de2b56dd"
    },
    {
      "path": "frontend/src/composables/useVoiceInput.ts",
      "sha256": "18f1b6268ddffed9caffbd625da69f688954f6772456a1f8d290a50030883748"
    },
    {
      "path": "frontend/src/config/constants.ts",
      "sha256": "3f1f22f700da343f4be0af6557d5ebfebdac188c2e77b99859764620d4a93761"
    },
    {
      "path": "frontend/src/config/holidays.ts",
      "sha256": "5682d86f65dba789f5b7a1ae04884a414fdae20e592a298b476e3ce24a87ab51"
    },
    {
      "path": "frontend/src/config/learning-round-release.ts",
      "sha256": "2857a710c36e4ea84b37dec196d2a647a31575582228bdbd44253c60fc581e24"
    },
    {
      "path": "frontend/src/config/student-ai-entry-mode.ts",
      "sha256": "d1636c71790c5a04b4b60fa8bd7185342950f64c48d46946f1abef25b21e8564"
    },
    {
      "path": "frontend/src/config/subjectColors.ts",
      "sha256": "bfcaa4d52df2684c1682e7913add748fb186247562dcf9f69a0570ca0e3da0fb"
    },
    {
      "path": "frontend/src/config/teacher-workspace.ts",
      "sha256": "0b687cda3350eb69568df109157ad7ca5df27ac54805357365e7098279ecb867"
    },
    {
      "path": "frontend/src/config/theme.ts",
      "sha256": "21812aa8464e2495129f9016401acf861b13510ce91ce0cf36e21316623a7ef5"
    },
    {
      "path": "frontend/src/env.d.ts",
      "sha256": "100470970fc4267c0fa917b67dc906c4b24be865a430ce4023b58bae5dce295e"
    },
    {
      "path": "frontend/src/layout/account-actions.ts",
      "sha256": "b5a5b68f5033822736f4db839529938786659be0010c26d1cd42c4af49860e1e"
    },
    {
      "path": "frontend/src/layout/AdminLayout.vue",
      "sha256": "76e1f33e0767966799fb958d1a64db25502ac390f7b1ec801a23918b93d13906"
    },
    {
      "path": "frontend/src/layout/AppMainLayout.vue",
      "sha256": "04c84c32f3f3023549678c77d91cd6802eb07eb354db6ad40575f370ce17601b"
    },
    {
      "path": "frontend/src/layout/AuthLayout.vue",
      "sha256": "b3f0ede9a4d367105d90bb56a0ca1c1d2965827410bf64dc55fe0b15a01f2c49"
    },
    {
      "path": "frontend/src/layout/components/AppFooter.vue",
      "sha256": "88e0b46e7a841615e2ecae2e450d166f5a870bc3670c75a839406966f4f3eea6"
    },
    {
      "path": "frontend/src/layout/components/AppNavbar.vue",
      "sha256": "6252f103ce1772f1c06654c57acd14c75daa31fecd67e5fba0c7c4c671e7ec69"
    },
    {
      "path": "frontend/src/layout/LandingLayout.vue",
      "sha256": "51aa88af1efacc8189f3cb8e5d1491af4f40997466c8036a8933246dd443380d"
    },
    {
      "path": "frontend/src/layout/ParentLayout.vue",
      "sha256": "01d4f6b85c48788e70504bb673fc1b3a9dea98ffb5aec7c4cec0d5686ce4ca90"
    },
    {
      "path": "frontend/src/layout/StudentLayout.vue",
      "sha256": "816f29390fbd318ebae0de301fc879e301d7bfeaebc09ffb2743dddd4e1305bb"
    },
    {
      "path": "frontend/src/layout/TeacherLayout.vue",
      "sha256": "85d631a30a20f372959baa61e08b15e137b41a3cbd872b3a552dd2a74d3df27b"
    },
    {
      "path": "frontend/src/learning-media/authoring/.gitignore",
      "sha256": "96867942c2b217544349a15377d994b24e84908daf75de6b230779c28f56f136"
    },
    {
      "path": "frontend/src/learning-media/authoring/characters.jsx",
      "sha256": "11ab4e8226ad16d6f9fcd3094e56541b4b4153dfc981bc110605fe6c9cf05671"
    },
    {
      "path": "frontend/src/learning-media/authoring/make-audio.py",
      "sha256": "69cf498a56a54395915ec3c706d640ced6788648276f722b51eb95530c4eb7f1"
    },
    {
      "path": "frontend/src/learning-media/authoring/render.mjs",
      "sha256": "c17c5dd8518a68e3469c0c7b27eb823472ee634098819803396576bb3f5eb836"
    },
    {
      "path": "frontend/src/learning-media/authoring/scenes.jsx",
      "sha256": "d850588e3f75a26937158047b072e15d35e4eab9998a3af3f8a72b9adc33e24e"
    },
    {
      "path": "frontend/src/learning-media/authoring/unit1-scenes.json",
      "sha256": "d56e236c56425e57c6b466fa4ec5b67ca965fa01e57ee2fdc2ae65f1b02b5642"
    },
    {
      "path": "frontend/src/learning-media/authoring/Unit1.jsx",
      "sha256": "20079b1af64dc74e7c8b47426180ea970f00a26f06b12cb86f85cb8b84d8dfec"
    },
    {
      "path": "frontend/src/main.ts",
      "sha256": "06b3ddacef9f757f884577a2c4f0c53ef8a390f38995a74482ed14b470502ed9"
    },
    {
      "path": "frontend/src/modules/ai-coach-latency.ts",
      "sha256": "f8dcec709bc831fcdb31f3b061846e87ab3b915754fd1d59b8060222417ca927"
    },
    {
      "path": "frontend/src/modules/auth-session.ts",
      "sha256": "ebe6ef27b1d4bc78bfe73a2d68f59ce821586e70320a78041f9bf4182cb1aa33"
    },
    {
      "path": "frontend/src/modules/chat-turn.ts",
      "sha256": "83d562452f87da7d6cbb6e414170f1df687b9d5534833631b238fd9c04cc5901"
    },
    {
      "path": "frontend/src/modules/coach-composer.ts",
      "sha256": "d7b44aacf0ea6a80321c61014cbc127cad0fd18e0e3632622e64771cdd73f187"
    },
    {
      "path": "frontend/src/modules/coach-material-selection.ts",
      "sha256": "fc233674247499020253618656a3d0ddd31bf008708e974481919e36a8327a0b"
    },
    {
      "path": "frontend/src/modules/coach-model-label.ts",
      "sha256": "5d835cb33e1067a36a1d4d61eba37d6830b18bd69580992f9377543512cde679"
    },
    {
      "path": "frontend/src/modules/coach-session.ts",
      "sha256": "2596fca80775a5dd28befa9b565e91a467c9b93e5e5f1750716398a21c337656"
    },
    {
      "path": "frontend/src/modules/course-shelf.ts",
      "sha256": "97996ea518c407d1d801b96f69953b3aea2bce1e9907180708ee3d933e53073f"
    },
    {
      "path": "frontend/src/modules/default-coach-conversation-instruction.ts",
      "sha256": "cbd919478efa0977197b197ce0cd3e5d8e169d4a9191c8da1c06bb1791aebba9"
    },
    {
      "path": "frontend/src/modules/goal-suggestion.ts",
      "sha256": "4ed1176b9d977f9495d20883dd1878f3d1568198b68fcd98065d062d567ca6aa"
    },
    {
      "path": "frontend/src/modules/install-shortcut.ts",
      "sha256": "8088a9fd39d791e0c5617419d49727ce071d50356f3e3144340245d88ce92568"
    },
    {
      "path": "frontend/src/modules/learner-course-journey.ts",
      "sha256": "63a2bb11a6795bcccbe8b1d6fe566201f4a700953022df51613bcc9dd287065a"
    },
    {
      "path": "frontend/src/modules/learning-answer-workspace.ts",
      "sha256": "7f5faa19b3aa93932671235490c95c9d8cc8a7860ea8bc8b2724070250f8475f"
    },
    {
      "path": "frontend/src/modules/learning-assessment.ts",
      "sha256": "ff4f38a88238e74ae2f041fc2ecde27322047af161bf88b73c38aff7e59eb76a"
    },
    {
      "path": "frontend/src/modules/learning-coach-action.ts",
      "sha256": "790345e36484f47af799fedd404a37b5a6131bb950f6604e3dddd42917979be0"
    },
    {
      "path": "frontend/src/modules/learning-completion-feedback.ts",
      "sha256": "16beb5b338abe78b4c38ef3076334bcbd996a970f580728628bd95c64e7211fa"
    },
    {
      "path": "frontend/src/modules/learning-insight.ts",
      "sha256": "7f4836f9ab620718051cfadea4dcb25b0ccbf8d83c93c34a55df7448e6b25ac0"
    },
    {
      "path": "frontend/src/modules/learning-materials.ts",
      "sha256": "4359dd807380d1158fa3fad8ee543b2ec5ed1679f20676e6bbff22af5378086c"
    },
    {
      "path": "frontend/src/modules/learning-plan.ts",
      "sha256": "5a63515f5752b316a191c5544dad69cbae8735edd8f94c6b0c6693b4baffa8f7"
    },
    {
      "path": "frontend/src/modules/learning-report.ts",
      "sha256": "32dbd809063c7d914d7652536ec99adf759b9b3612823bcb4a6dc8ec5eb849e9"
    },
    {
      "path": "frontend/src/modules/learning-round.ts",
      "sha256": "724ce7191501a8e6b345fe25b5d4c8683c62430f760b43e3896908a799492f61"
    },
    {
      "path": "frontend/src/modules/lesson-animation.ts",
      "sha256": "7daf47ac159d68f9b4690bfa42999354b2fb5940cfc255308c3650a25ee3d007"
    },
    {
      "path": "frontend/src/modules/lesson-five-step.ts",
      "sha256": "c22f28f7c16a746343946e1a897a971064552bf83cff2a671879b9ddb8d76a6c"
    },
    {
      "path": "frontend/src/modules/parent-guardian-relations.ts",
      "sha256": "dbb46e897abbadef11269a1f2d6be0a6672d50809c288a23c2237559031406c8"
    },
    {
      "path": "frontend/src/modules/parent-notifications.ts",
      "sha256": "69e84ea816e48ea5d01b86d224de2dbcd2d621ee0f44c9fe4c5efc3c54023b82"
    },
    {
      "path": "frontend/src/modules/parent-practice-report.ts",
      "sha256": "07d9ff9fb991657f20c29084f336ac9b7e462385612c53737ece6623b2223f70"
    },
    {
      "path": "frontend/src/modules/parent-progress-report.ts",
      "sha256": "6a5b810ec3b76dd591cacf7f1d66e5a124d81ba776d759b2bbff424c89260e9b"
    },
    {
      "path": "frontend/src/modules/parent-reminders.ts",
      "sha256": "0ce0c25726743e27132e3de9266e8519fe1007d53bbd7ce8f05aac60384a393f"
    },
    {
      "path": "frontend/src/modules/parent-self-account.ts",
      "sha256": "8ac18a97aa9960638ddbeac613cd6906c41a7322a505e356ed594a60ae03bdce"
    },
    {
      "path": "frontend/src/modules/parent-task-calendar-future.ts",
      "sha256": "d9d3a1d2eb8356af6aa2631f0ffa7f5091205b2db39de4f4bd80c44c6ecca3fc"
    },
    {
      "path": "frontend/src/modules/parent-task-calendar.ts",
      "sha256": "1876279358bbb1d84a8919ade9117ee4233088129280cb5e10ee91c399a41751"
    },
    {
      "path": "frontend/src/modules/parent-task-summaries.ts",
      "sha256": "242ed986e515d92fd1e3039ca68141a1a0a96f2e931db99d1dd3e874b601bb6d"
    },
    {
      "path": "frontend/src/modules/parent-task-summary-children.ts",
      "sha256": "75813ced093f215189437244170dc34c2c9ccd7e6d354379641d7e7fc2d8125c"
    },
    {
      "path": "frontend/src/modules/photo-camera-crop.ts",
      "sha256": "21652287a924fd2aa952ca87138ae2ccb7380fec2ae1863e94f150e38b2f14d2"
    },
    {
      "path": "frontend/src/modules/photo-study-image.ts",
      "sha256": "5a5cafedecef5714112e4f09c47bac01ff7d12d1c99659aa1e1c8ae5f48c6b4f"
    },
    {
      "path": "frontend/src/modules/photo-study-navigation.ts",
      "sha256": "e0fb98d08bfcd427aea9218ca79187424308b10fe707cc7d58609a987fb18f44"
    },
    {
      "path": "frontend/src/modules/photo-study-save.ts",
      "sha256": "dac664953f2705e4985c7578d3b0b4c7a7d00c22846e1f3e6379e5e725392978"
    },
    {
      "path": "frontend/src/modules/photo-study.ts",
      "sha256": "b70f9db74805f7f55df2a76ed7ec8d4d6b5d6588fe24fafb6103383295f07c7d"
    },
    {
      "path": "frontend/src/modules/product-analytics.ts",
      "sha256": "8b5c1aaaa1bb923a928407406caeb2db5e68ee743766fb347e0b4ed3a038ae9e"
    },
    {
      "path": "frontend/src/modules/product-usage-clock.ts",
      "sha256": "eb9048b7b8dc6fa56d048f7c6acd490ddb378d0adc0f7183d28c92ed70c4d97c"
    },
    {
      "path": "frontend/src/modules/self-directed-courses.ts",
      "sha256": "9691f6979b2c0e51ff634d439b00be33beb0386ccbf3ea5d221e143ba93151b2"
    },
    {
      "path": "frontend/src/modules/student-account.ts",
      "sha256": "829a3926a245e4b7ff9997829730a2ebbdc30a9599ad3fdb45f08e260ffc3605"
    },
    {
      "path": "frontend/src/modules/student-attention-center.ts",
      "sha256": "b6bcffe24172ecfbc640cf2904af59336b3cdac9050f796f447d2b52e1cfc545"
    },
    {
      "path": "frontend/src/modules/student-collaboration-reminder-inbox.ts",
      "sha256": "77bab95b0b120f4f5940f69ebdd219a2a1f824f287679599010c7015b69c599f"
    },
    {
      "path": "frontend/src/modules/student-paper-assessment-upload.ts",
      "sha256": "69a6e3f28a43f23d75b7e1fde1cef866933411a1b5d70c50e73eaa412f792260"
    },
    {
      "path": "frontend/src/modules/student-paper-assessment.ts",
      "sha256": "f722864a3276c7680c2fb01967eb05f1ecd2e673c1bde2a9d965d80e086d8114"
    },
    {
      "path": "frontend/src/modules/student-periodic-learning-summaries.ts",
      "sha256": "0fa988af2d9d7b303684cc74e9981f344c85d5f0b917f88784ce1ab1de73480b"
    },
    {
      "path": "frontend/src/modules/student-periodic-summary-notifications.ts",
      "sha256": "ed5cf26637510dc930be36d02a6e8afe5535bab12ed973693f5da20f217a9520"
    },
    {
      "path": "frontend/src/modules/student-style-theme.ts",
      "sha256": "193f69ac6a8d13d9c0df280e5a0ba377d00704cbf9bca0f5ecd9b7c3b9510467"
    },
    {
      "path": "frontend/src/modules/teacher-paper-assessment.ts",
      "sha256": "d0c35542555adc2952939bbd9b1bef1c79b2ee911342d00aa6f66b9577efe6c2"
    },
    {
      "path": "frontend/src/modules/teacher-question-authoring.ts",
      "sha256": "0edc6b61880d284b78a05f2dd0331332d964b0503ec954346e0e246c57d44187"
    },
    {
      "path": "frontend/src/modules/teacher-task-composer.ts",
      "sha256": "743bc17d8003b16d81cf56eae9bbf2381f2449099cd28868a82f95bdcbce5ab9"
    },
    {
      "path": "frontend/src/modules/teacher-task-v2.ts",
      "sha256": "2e7b372f9ed95122c74575e6aa838fbec674dad0e120854d754cf40cea5f71bc"
    },
    {
      "path": "frontend/src/modules/teacher-whole-paper-batch.ts",
      "sha256": "556fcfba3ba9f13bba35afb3615cbc337126be01b053a069ee4dccde66a4d0f1"
    },
    {
      "path": "frontend/src/modules/teacher-workspace-context.ts",
      "sha256": "28b37910f40fd633b18d101154353bef26924869b4d433bcd871960559dceaef"
    },
    {
      "path": "frontend/src/modules/teaching-reviews.ts",
      "sha256": "ea407c2f0a40f8cd1fa47fe8b24af2d21dd962c283aa1c8fabf11a377c747131"
    },
    {
      "path": "frontend/src/modules/test-center-preview.ts",
      "sha256": "5d8b44977b26df4917cdd532e21bc1b68e9eeb0fb93d3141c167617c054ef963"
    },
    {
      "path": "frontend/src/modules/today-learning-overview.ts",
      "sha256": "e9c0830d49b5f4516bac30701ee25d623e44d5443168cd63d226994cce019716"
    },
    {
      "path": "frontend/src/modules/wrong-question-coach-route.ts",
      "sha256": "ad27c6cd70090cebedc9cc659a6ee0d0478622caf96e4b265f46001d3dbed57a"
    },
    {
      "path": "frontend/src/modules/wrong-question-correction.ts",
      "sha256": "0c600e844dcdf44c33493d44bb1a82fc24be1f6daac6d005dc463ebeb25d5919"
    },
    {
      "path": "frontend/src/modules/wrong-question-geometry.ts",
      "sha256": "ea4c7c460de11b226606d7c01135be1681ba1f5e32e0324f7cd9eafa7601dfb9"
    },
    {
      "path": "frontend/src/modules/wrong-question-learning-session.ts",
      "sha256": "b003278f219b5d5e06cbd8f54ebdae2899215358d31b5fae183e9f723099feac"
    },
    {
      "path": "frontend/src/modules/wrong-question-load-failure.ts",
      "sha256": "ad5a9a455196cbd47109d5cdd68d1549cb6a0d4f7b1f2aae4a4bb7f7daafc835"
    },
    {
      "path": "frontend/src/modules/wrong-question-notebooks.ts",
      "sha256": "406bfc58cc29c98a7c1d5b3eb0f645b93c90ff32d6f8f994913bb4baae84fa10"
    },
    {
      "path": "frontend/src/modules/wrong-question-session-adapters.ts",
      "sha256": "e1a08f179da0c4d356318a932e3e0ad3391bad0577d95cf7ede2377f6a5df958"
    },
    {
      "path": "frontend/src/modules/wrong-question-stream.ts",
      "sha256": "360708c3b539ce123d1de9e2f92038b6f6da33f519ff046f1e2d2636877b0ab2"
    },
    {
      "path": "frontend/src/router/guard.ts",
      "sha256": "329ca056ef4d34f3e03cdfa09373f7d6a85e84a7d41e2089ab6b63c515939852"
    },
    {
      "path": "frontend/src/router/index.ts",
      "sha256": "d15b2936c7aef64c05ad09ed415d0032ee168ce3778d7f53d37a65fdd981b12b"
    },
    {
      "path": "frontend/src/stores/app.ts",
      "sha256": "b147ff136bd583af01d43753869e8d4d158b5c3aaa6291e8d27d0d65ad48c13f"
    },
    {
      "path": "frontend/src/stores/auth.ts",
      "sha256": "f6d8efc2de4f86edcd3d40627c5a6da54e96116dfed14f8193b11aa16ce463b5"
    },
    {
      "path": "frontend/src/stores/batchGenerate.ts",
      "sha256": "52b4487eb36a36c9dfd024fe137a8a00cc578e5bffef17447f63f385f1f68562"
    },
    {
      "path": "frontend/src/stores/index.ts",
      "sha256": "a5838f2654fb92ed4748f8e34f7a28d6233c966123f27e3f86af7a099366c55c"
    },
    {
      "path": "frontend/src/styles/english-read-aloud.css",
      "sha256": "c41f2387f23a1cfeeb3b08a667a3bf56437dd757ad497c80dafd072300bd2093"
    },
    {
      "path": "frontend/src/styles/management-layout.scss",
      "sha256": "cd20e0bad4e22c2875b1f90a80728f0a68e9131c0422d6b64583c1d5ccec729e"
    },
    {
      "path": "frontend/src/styles/test-center.css",
      "sha256": "91d481f93bfb3aa27fc391caf1a6f7566216f84dfa67c90a189eaacecf3679ec"
    },
    {
      "path": "frontend/src/types/index.ts",
      "sha256": "6792d4a8b59f25af29624b7f62517346262a4d713b436314cea881b967694d05"
    },
    {
      "path": "frontend/src/types/markdown-it.d.ts",
      "sha256": "e404bf7f1412af6a8b2bdb6bb2790ac066d5b10ee7647758420a123e8fb36b50"
    },
    {
      "path": "frontend/src/types/router.d.ts",
      "sha256": "5a9fec3e5292252c3869c457acf8a6c4800ac8b59b2cdf1d859c1ef7a7efe061"
    },
    {
      "path": "frontend/src/types/user.ts",
      "sha256": "9ba5e0325bcbcb4e03f0b52b1c22ee623bc0dd2c92cb00ed8505f651758b0099"
    },
    {
      "path": "frontend/src/utils/aiCoachQuestion.ts",
      "sha256": "1ac02a6bcaf0448de2c5e5354cdeee88ab09d5db85f6a296d370bc59b041c036"
    },
    {
      "path": "frontend/src/utils/coachConversationPresentation.ts",
      "sha256": "aeda5edc2d69f296e50476f74ec40720645b031b27a61b0571edc4e6cfa0720c"
    },
    {
      "path": "frontend/src/utils/courseCoach.ts",
      "sha256": "a91116a8751578debdc5d59b0bcc4e01a7947206bdc68ee4592a9b7a8ecbf127"
    },
    {
      "path": "frontend/src/utils/geometryDiagram.ts",
      "sha256": "f357144e742a251bb81e3a0c55b82636022cf4588b596df6b4e8cf121af492a8"
    },
    {
      "path": "frontend/src/utils/loginError.ts",
      "sha256": "7f02d57d4b9a70d8017aebef8e7ef512006b19f231e9bbfa67101507e2aa6bf0"
    },
    {
      "path": "frontend/src/utils/mathDiagram.ts",
      "sha256": "1fdc206541693c2748e160757d192b9f95f661ef09386d80e4755d22ed915449"
    },
    {
      "path": "frontend/src/utils/mathMarkdown.ts",
      "sha256": "364b27193d46ec2f74537ebcc2cd32854fbbcb467d54574dd0b50b8120d9be0f"
    },
    {
      "path": "frontend/src/utils/richMarkdown.ts",
      "sha256": "58138ff322bb5d86b3d8156d9b7846b2611b9a3db96782ba5276c822c89de7ad"
    },
    {
      "path": "frontend/src/utils/storage.ts",
      "sha256": "6a5a3c7f8b2177e475e86ed8c295fbcd6722f818c6eb0aa581391a06718a5900"
    },
    {
      "path": "frontend/src/utils/wrongCoachPresentation.ts",
      "sha256": "945a6259c0792acb29185896b9aca4dd4b43be97ac10f7f14d82abd6899e1813"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/geometry/curves.ts",
      "sha256": "42ec75c2b84354ae8bbfb49790011af2f9301755eb3812a966f39eada8176db6"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/geometry/index.ts",
      "sha256": "3f1d623234e42aa0fb8a9305c7396e2837c03824b44f6a82ea3325d2745c92bf"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/geometry/kernel.ts",
      "sha256": "4d757058b921dfa2ec5f56d2e5e6f6d83742649f45ac6745b14ca888bfa1c54f"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/geometry/math.ts",
      "sha256": "b8e513f280c1b84eb6909aa00bbde3346ae417c42efeaf32d222922e9cd7f339"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/geometry/regions.ts",
      "sha256": "ac8cf80ce427306692a19148f91f64789c48355b8e33952be1099cc29b4930cc"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/index.ts",
      "sha256": "4bcdf8d331a84bf919214b29a960811e86dca404001b538843d89cf1325e580b"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/language/lexer.ts",
      "sha256": "27b4c06b38085aec00930852a0288887a74818d366342b0845ea32cffd66b2d5"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/language/parser.ts",
      "sha256": "1891d020779396d4144c71f07135642dc0b7c08b3cc09e53cb99814ded7c9c52"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/LICENSE",
      "sha256": "ee01e7768f15f390f3a805dea75182849ceb28b9fd51acc01eb6b907bd501411"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/README.md",
      "sha256": "e0d3ca5fed521c007baf621ad63a32ac001006631032fbe773decd081c4565ac"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/render/layout.ts",
      "sha256": "4ed19f26ccd6afe7b05e78fb1d5f1726b4d3dafc716d846d2963b54e12e7d790"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/render/svg.ts",
      "sha256": "c0f7050ae2a247b8336e141ece934e9b7d8dea511fca3986ae0a8673537fb27f"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/runtime/evaluator.ts",
      "sha256": "4e19e2e7d7bd4cc4daf2d09a4b735ddbd6f1300ecbd78a4055a37db2c4421f70"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/runtime/styles.ts",
      "sha256": "0cf9601277005f04e8097a1510b1b6bd8158caeebbb50cc8688e2fa1f4846090"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/types.ts",
      "sha256": "13664dff784a9d30474ab15f2b15ba03823d1f454483513959f58214faa1433a"
    },
    {
      "path": "frontend/src/views/admin/AiModelManage.vue",
      "sha256": "02ed90293ace804b02ad91fcf1fcfa6f26fb7a9df09541f78f04c4d97d2d2d76"
    },
    {
      "path": "frontend/src/views/admin/AuditLogs.vue",
      "sha256": "759c3ead61cf4b8f2c3c135209fe2979fc2fd722a5867eb92d4232516da0e4b8"
    },
    {
      "path": "frontend/src/views/admin/CourseLibrary.vue",
      "sha256": "3ecee91024dd602410d6a0abc12b744617508c1d95dd8379c91edbc4aec60f29"
    },
    {
      "path": "frontend/src/views/admin/Dashboard.vue",
      "sha256": "c6680ff2fac2c1dad06c682774115bb7d2842cfdab6fe18a302a01431838ce75"
    },
    {
      "path": "frontend/src/views/admin/GradeManage.vue",
      "sha256": "d52474fea5976fa8715e53b444d6cfd25dc730f9390aecb3fb0121c16e6530d8"
    },
    {
      "path": "frontend/src/views/admin/Grades.vue",
      "sha256": "6787a898f3498d43dc9840422f38efd5e679c0dec765af343ade11e3f589b0a5"
    },
    {
      "path": "frontend/src/views/admin/KnowledgeBase.vue",
      "sha256": "c99795d5c97e9eb1881d8f0437ad5637fd5cc73c52161676d7b88b1c4a4cd25c"
    },
    {
      "path": "frontend/src/views/admin/LessonQuestionBank.vue",
      "sha256": "8a35b4a546bba32d1ade42dfd82a7d61fadfa98b39bc759537215f2f56271626"
    },
    {
      "path": "frontend/src/views/admin/LoginLogs.vue",
      "sha256": "01ce6266e0e8a277d22186f737ff5781440baa590cf67e40c2bd2e0a541675b0"
    },
    {
      "path": "frontend/src/views/admin/ManagementDashboard.vue",
      "sha256": "729bb38522fd5e3d7df22f093dc8c8defe6e5846105f85b71e1b5c4d7fc8bd54"
    },
    {
      "path": "frontend/src/views/admin/Models.vue",
      "sha256": "8357fcdafcb504d415191f249663664918ee3f92573298014bb6d0cbd52f7067"
    },
    {
      "path": "frontend/src/views/admin/ProductAnalytics.vue",
      "sha256": "00542c70dc2af8a37dc2c1f718859d60c3ec046a3b8791eb8df3066322d9698e"
    },
    {
      "path": "frontend/src/views/admin/ProductUsageUsers.vue",
      "sha256": "e939f820cee16db19c22640a27295de1e7bd4cfc7b8b62b97a850130207d019e"
    },
    {
      "path": "frontend/src/views/admin/ProjectsAdmin.vue",
      "sha256": "642cfe1bd13e86573dde2810c294dc449ed75d755e94be8b7c01d61928e4a924"
    },
    {
      "path": "frontend/src/views/admin/Prompts.vue",
      "sha256": "8dd7d4bfbd2d1e423ffd66a61049daba0e6e3167cb03c06eb81714acb3cc196f"
    },
    {
      "path": "frontend/src/views/admin/Questions.vue",
      "sha256": "51a75e75a19ab219ab966ab1b410b380a9783e5512eabee5787dcf1a2929d454"
    },
    {
      "path": "frontend/src/views/admin/Roles.vue",
      "sha256": "4c6188d277df96b17f253c945e61b9fd8e95ae829cedc8546e197e07753c60da"
    },
    {
      "path": "frontend/src/views/admin/Settings.vue",
      "sha256": "1a72cd2b27336100ea577593346b22255ec6f23f2330d8cf338de2eaf5d399f8"
    },
    {
      "path": "frontend/src/views/admin/SubjectManage.vue",
      "sha256": "a503a226699f808cd51406fe2a0ec2817781768bdabff8014abeb9accb0fea7d"
    },
    {
      "path": "frontend/src/views/admin/Subjects.vue",
      "sha256": "0feccf7c68fdaa655d4c1b5d47b7135344d4e91bdcbd604693aa750b635fd9ef"
    },
    {
      "path": "frontend/src/views/admin/TextbookKnowledgeReview.vue",
      "sha256": "77c7d9ed37dd8b4ee51c920a1232d8d3eff6de8c4e66a92e7c8d83ccc0732d6a"
    },
    {
      "path": "frontend/src/views/admin/TextbookManage.vue",
      "sha256": "7ba4c34b0b1201ed3252e50655b1f18ae6bc4eb7df64a3a933855d98653e741e"
    },
    {
      "path": "frontend/src/views/admin/Textbooks.vue",
      "sha256": "8cdf585eba41231d18acad5914481227ddbcc38c6724ea88da33033d6efeacee"
    },
    {
      "path": "frontend/src/views/admin/Tokens.vue",
      "sha256": "1d615c0741281e77e6ac828242a1fb219aadb1dba633427f94be681c274a2f28"
    },
    {
      "path": "frontend/src/views/admin/TutorFeedbackReview.vue",
      "sha256": "2297c44c75e9cdf2d37d7d513d7689a265f7e616dd91535fff406e25f2b36fd5"
    },
    {
      "path": "frontend/src/views/admin/Users.vue",
      "sha256": "6d0f1456954ddbe437c1ef232854c276b6532a8c4b14f499c1c68e00e7495b95"
    },
    {
      "path": "frontend/src/views/admin/VocabularyDemo.vue",
      "sha256": "55ae64dbd840af813ff4ec6f231de143418fafaca3404a3a4247f4510ace2332"
    },
    {
      "path": "frontend/src/views/admin/VocabularyManage.vue",
      "sha256": "b01b3e6f4f683ff8b605d483b1f35192bda71708cb09bd2115a9e96d07aad1c0"
    },
    {
      "path": "frontend/src/views/auth/AdminLogin.vue",
      "sha256": "efe186099c4264fd34190b62e4efa07014fec323e9ad2037b18643efafbf0a9d"
    },
    {
      "path": "frontend/src/views/auth/components/AgreementCheck.vue",
      "sha256": "dcd3e75c1fecaee13689d2dfa91b0b3eba46366353bb65982b91d9b3fe137029"
    },
    {
      "path": "frontend/src/views/auth/components/AuthRoleArt.vue",
      "sha256": "744acb9f106b3d032b015b5391fa8ac9559fec6b2da14d75cbe6c69194cbd80e"
    },
    {
      "path": "frontend/src/views/auth/components/PasswordLoginForm.vue",
      "sha256": "0998f2446d6aa7901e5a0138cdc8f0e410ec1caa5eb55778c21ac388f2d4fb6d"
    },
    {
      "path": "frontend/src/views/auth/components/RegisterRoleSelector.vue",
      "sha256": "698c8e46bf183446d16559ccec16c87c69f5fedf74e629ee530ae3ebb1bb6143"
    },
    {
      "path": "frontend/src/views/auth/components/RoleSelector.vue",
      "sha256": "d6e7dcb376060540aff9daae7e9e321cc4b02b416a1488d310b766528c621858"
    },
    {
      "path": "frontend/src/views/auth/components/StudentRegisterForm.vue",
      "sha256": "da5aaccf59cfb86176eb9dbad1036cbf54f3b03dfd3584d20eb08fdde871de86"
    },
    {
      "path": "frontend/src/views/auth/components/TeacherRegisterForm.vue",
      "sha256": "d957bc5118310deb04f9e275ae5337805952b8d450052c1da2969c889f7351f3"
    },
    {
      "path": "frontend/src/views/auth/login.vue",
      "sha256": "37ad1765be6481a6d7f03f01622bdd4d65ff8a4d0e38fc192dd6a15956e49719"
    },
    {
      "path": "frontend/src/views/auth/register.vue",
      "sha256": "95bcebc1a7a1d26cadfd8b5887fee0c5929e015c9fb498dcc511382e6ae471d8"
    },
    {
      "path": "frontend/src/views/error/NotFound.vue",
      "sha256": "5ef1b8fdafbadef7d844398ef937848d746954311d0add9e330cbebb49a7f5c7"
    },
    {
      "path": "frontend/src/views/landing/homeCoachLayout.css",
      "sha256": "0e0a6aed020c142434962c7faced15c001aee9a0e231ec0449bf6ce8520c25f6"
    },
    {
      "path": "frontend/src/views/landing/HomeCoachLoginDialog.vue",
      "sha256": "7fefc7be7f982e59f6c020d38737a23bf43a0852bb36b38da805a640d4a48380"
    },
    {
      "path": "frontend/src/views/landing/HomeNavigation.vue",
      "sha256": "b81bfb49fcb44b89cb40b964cd04a691ccbb1e411530e046f56fdb53542b27a0"
    },
    {
      "path": "frontend/src/views/landing/homeWrongbookExamples.ts",
      "sha256": "bd8e5093a536813899e77bcc4ade64920574126cdc522a4f51740cc3b472a3e4"
    },
    {
      "path": "frontend/src/views/landing/index.vue",
      "sha256": "f26f967b36166a40dc5fa9e792bcfa5f80021f6f75b2014da6f56d67691e84cb"
    },
    {
      "path": "frontend/src/views/parent/CollaborationReminders.vue",
      "sha256": "2ba41b9efd5b04262f0d3f1d9816635ffb101ce81a25a607d3242c9dbf41d552"
    },
    {
      "path": "frontend/src/views/parent/Dashboard.vue",
      "sha256": "679dce26e2e6eeb00fd6ef4a85c9375e1e6d06a10143f8f266345b46dfd11278"
    },
    {
      "path": "frontend/src/views/parent/LearningReportDetail.vue",
      "sha256": "f411914755c0c3a17526f106816becd9a42b2001df062024c3eb94a6a725bfe0"
    },
    {
      "path": "frontend/src/views/parent/Notifications.vue",
      "sha256": "f2775613592dc96914e460a7dd06aade127bd2d825fe15fcf04d6a52a333ebe1"
    },
    {
      "path": "frontend/src/views/parent/PracticeReport.vue",
      "sha256": "e561a306fd69f47009b757631acb37b55fac97322b1fa902d6618dbd3faee745"
    },
    {
      "path": "frontend/src/views/parent/Profile.vue",
      "sha256": "6ea3fd3a3679d9360a748debf3e9c57d65ecde29a203d95dc52e57c175e15e0e"
    },
    {
      "path": "frontend/src/views/parent/ProgressReport.vue",
      "sha256": "b66aa51e278ec767b76fee26e18a454eb9dc35e93e98e54316873455bf29a050"
    },
    {
      "path": "frontend/src/views/parent/Report.vue",
      "sha256": "679dce26e2e6eeb00fd6ef4a85c9375e1e6d06a10143f8f266345b46dfd11278"
    },
    {
      "path": "frontend/src/views/parent/WrongBook.vue",
      "sha256": "ba85f197faa3b3c12aef656c0594c924f669068cc22459245cd29254ddfa7ebd"
    },
    {
      "path": "frontend/src/views/prototype/AiAssessmentDemo.vue",
      "sha256": "22eef884a17d5077b9da85863e9d9d94d34bbc1ab4ce8e319d5ee8eed5df766a"
    },
    {
      "path": "frontend/src/views/prototype/AiQuestionBankConversationDemo.vue",
      "sha256": "4c2553765d423af74faf7fc89c477b9f1e432ebe6dd9c1e112adb50182a8be6a"
    },
    {
      "path": "frontend/src/views/prototype/CourseLearningWorkspaceDemo.vue",
      "sha256": "6f367b30a4e095d36fb24d0c239cbeb4a530d2ed798f43b14256c4add14b1d2a"
    },
    {
      "path": "frontend/src/views/prototype/Grade8LearningCoachFlowPrototype.html",
      "sha256": "e9f5b71ed2047c7723705e787f84cc52f9ff495d11943d82d384cc4096ef6be8"
    },
    {
      "path": "frontend/src/views/prototype/KnowledgeLearningEntryDemo.vue",
      "sha256": "2e8ad442f55bf60ea2588c2d6b80bef8c39e8f4ec2d249854daf377f5f543230"
    },
    {
      "path": "frontend/src/views/prototype/LearningCoachDemo.vue",
      "sha256": "b6129ae04a13c98d0b5ad42051b764dc0de228231385d1c1e1e8d77961b5d0a7"
    },
    {
      "path": "frontend/src/views/prototype/LearningHomeDemo.vue",
      "sha256": "99582c094840ec6f8379124ec26da22d19ceaa5b8afc40555c363edb9cfc7e69"
    },
    {
      "path": "frontend/src/views/prototype/TestCenterPreview.vue",
      "sha256": "4e02a3d035d550bd254b830d7e928b95843fe5cc53c27cdc231fef806544fde7"
    },
    {
      "path": "frontend/src/views/prototype/UiComponentsPreview.vue",
      "sha256": "1f5311e2115d3f70827bee2914422675ad9986fbbfa5a30ee51616a4cf0eeca2"
    },
    {
      "path": "frontend/src/views/prototype/VocabularyCoachDemo.vue",
      "sha256": "ef001c0afddb39136e295c4f9069c633834f8ad9dbec4428868f78ff97e3bdaf"
    },
    {
      "path": "frontend/src/views/prototype/VocabularyCoachHomeDemo.vue",
      "sha256": "15545b7dfd9f812a9fac1951313b6adb34360b96fda8e520b87117436d88e385"
    },
    {
      "path": "frontend/src/views/prototype/VocabularyCoachIntegratedDemo.vue",
      "sha256": "57c6356668aebef5a76142cc766eb665685bafcaf3b6cd5db2837ead409290c9"
    },
    {
      "path": "frontend/src/views/prototype/VocabularyListPreview.vue",
      "sha256": "2556b7199e46aab1d1be8c7311401e2352dc82aee1bef5431ce4142d76a9dd78"
    },
    {
      "path": "frontend/src/views/student/AiTeacher.vue",
      "sha256": "23fdff7d4511ba35fbd7e72c87a9783cdc2e7c089a738fbd49dc2020a88638c2"
    },
    {
      "path": "frontend/src/views/student/AiTeacherV2.vue",
      "sha256": "cd3350d0ede58d77520a33929ce7141788709df033f73886ffcb484a097471ae"
    },
    {
      "path": "frontend/src/views/student/aiTeacherWorkspace.css",
      "sha256": "e0bfb3ccad608003967a0616cf9e6d91374ec4a02013e180384e6355395fd1f2"
    },
    {
      "path": "frontend/src/views/student/coach-connection.ts",
      "sha256": "f410e5e2ea789fdd3db01fe26452bf194606cef9f402245f4d1b4e9449b74968"
    },
    {
      "path": "frontend/src/views/student/coach-preview.ts",
      "sha256": "cdf8ce2f3d8aceed926837a16c0a862104f2433e17ec018cea3375fb67707b69"
    },
    {
      "path": "frontend/src/views/student/coachWelcomeTasks.ts",
      "sha256": "fc382c864cbca63731863de354a97784aac1ea3307dae905ee0bba9b8b3f8d38"
    },
    {
      "path": "frontend/src/views/student/CollaborationReminders.vue",
      "sha256": "ced4d7338cd199678eac47e7acefa625cf5bcd870bad7a044a8ccc4f8dddfdf0"
    },
    {
      "path": "frontend/src/views/student/components/CoachConversationHelp.vue",
      "sha256": "e482b4b479e4f8fd9671f17c7dc55348a1126b78780954054fd072b3dfbd2b24"
    },
    {
      "path": "frontend/src/views/student/components/LearningProjectEditor.vue",
      "sha256": "4db964e5345f08f02ce29bef6f72a05e618c2f7524a030d6dbf0142c40a4075b"
    },
    {
      "path": "frontend/src/views/student/components/LearningSidebarMenu.vue",
      "sha256": "fa9faf122b17da30112f95fd4ce8330d1c7601ec232845b0981edd560776a914"
    },
    {
      "path": "frontend/src/views/student/components/LessonAnimationPlayer.vue",
      "sha256": "be65caae480d62fdce5dd61e5e5d3e381cef6e77539c22e0bff43a8cf8bd5ec5"
    },
    {
      "path": "frontend/src/views/student/components/LessonFiveStepQuizFlow.vue",
      "sha256": "21f7f2250dbc6c90d5db3b78475b5644429f1da1bbbf5a11afb9f4edd677d5db"
    },
    {
      "path": "frontend/src/views/student/components/NotebookCreateDialog.vue",
      "sha256": "1314ea000e97b54592816ebcec2c7fe5175ef4a95c67cd95c971ef05db20ad79"
    },
    {
      "path": "frontend/src/views/student/components/WrongQuestionGeometryDiagram.vue",
      "sha256": "8756449fb2979fdbc1633162e75332fafccce759dc24fd8da6d203c01eb32120"
    },
    {
      "path": "frontend/src/views/student/components/WrongQuestionKnowledgeTags.vue",
      "sha256": "3e2cc30618863c805589479953b8a51a1f711f5bd73a4176892c0ec9c8ae2bcd"
    },
    {
      "path": "frontend/src/views/student/components/WrongQuestionLearningHistory.vue",
      "sha256": "4d8f93cc3b75c30db395062ceb2d61c887264fe1d39c189a7090a9901e7a24c0"
    },
    {
      "path": "frontend/src/views/student/components/WrongQuestionSourceImage.vue",
      "sha256": "02bc4150529b011f02ab872cd754f24ccdf02eee347c8c59f1f0251d5777b0ae"
    },
    {
      "path": "frontend/src/views/student/components/WrongQuestionThumbnail.vue",
      "sha256": "d4922ee2262cc063671e518d06f664e2088e5bf76b3dbcb4459fe6199f7eb9bb"
    },
    {
      "path": "frontend/src/views/student/components/WrongQuestionUploadDialog.vue",
      "sha256": "ea61a0a0fc0704ad13ebe6b4a3d34cf7289342184ada642621f64dfe2a56978f"
    },
    {
      "path": "frontend/src/views/student/CourseCoach.vue",
      "sha256": "e99580e6310b076897e71d6ec6500b2c6a4ee6d09f7dce8298e7d859d55e8344"
    },
    {
      "path": "frontend/src/views/student/CourseDetail.vue",
      "sha256": "77444863a772a737f332316706b2edcbcd7fe9e85814e0cb413fb00a4cafc2c8"
    },
    {
      "path": "frontend/src/views/student/Courses.vue",
      "sha256": "5134eb814ab26e1b626bd7fd507bc238276bc98983282074ab58185801f88818"
    },
    {
      "path": "frontend/src/views/student/Dashboard.vue",
      "sha256": "bea013d866ea9f7e1e4898d4cc0c39711118c103e1295cc08ea21c14b0b40527"
    },
    {
      "path": "frontend/src/views/student/DesktopPhotoStudy.vue",
      "sha256": "4cc0da579817ebd425fd541fea9540b07e5daaa6ca991fc99d4b25dcd7a5856d"
    },
    {
      "path": "frontend/src/views/student/LearningCourseDetail.vue",
      "sha256": "4e42b532021e90e412d5827bd9ebdd1743a0767648e5e3c2d4d0d5de768ff92c"
    },
    {
      "path": "frontend/src/views/student/LearningCourses.vue",
      "sha256": "48714a565b36fadb40998f6b3b4961e5ab0f6ac22b3ac9ded7b5a08c398018a6"
    },
    {
      "path": "frontend/src/views/student/LearningLesson.vue",
      "sha256": "8d4ca6fd6282d81b2ac117ef15c91b0107424235da9934e4fd1f86773a4988f1"
    },
    {
      "path": "frontend/src/views/student/LessonFiveStep.vue",
      "sha256": "2aaf41a189096ffb3e9483688ef95d05caa3e50679bd488cf7a992616543c9de"
    },
    {
      "path": "frontend/src/views/student/LessonPractice.vue",
      "sha256": "52e346bf88f1cdd0ea1fa74be5d4441fce3831a54fb8c2714be5a677702f7ed2"
    },
    {
      "path": "frontend/src/views/student/LessonReading.vue",
      "sha256": "5221a21689584ffbc868cb20d32f21368fd4632f38c11fbf98d09bbf0967f758"
    },
    {
      "path": "frontend/src/views/student/LessonView.vue",
      "sha256": "5950a28e4d230f77d2a1a41fbc67b138548855f503f65ddf1f62a9fe12d11853"
    },
    {
      "path": "frontend/src/views/student/mobileCoach.css",
      "sha256": "9e58fd91f6c445a77563818e070a84190ac8f92115dd1c57ec1c978c3cf8337a"
    },
    {
      "path": "frontend/src/views/student/MobileTools.vue",
      "sha256": "078956cd7a436fb87d1c10ad9880aef5468a2ffe1a1838cb8e902c8e28153194"
    },
    {
      "path": "frontend/src/views/student/Notifications.vue",
      "sha256": "5f463d6a2c67fd954d62132453a7f130eea78e63164860634ddbc8d3d03007be"
    },
    {
      "path": "frontend/src/views/student/PaperAssessmentReview.vue",
      "sha256": "c47c1d45ecaf47f451ce76b0124fba117f0224ce6bb0f3ed8e3cd3a7229b98c5"
    },
    {
      "path": "frontend/src/views/student/PaperAssessmentUpload.vue",
      "sha256": "f9a1cde735e46cbaaf63098361aa8209acf802fa772769357827072f6d9474ce"
    },
    {
      "path": "frontend/src/views/student/PhotoSessionCoach.vue",
      "sha256": "d72a600174a5ace4e06cf4697ce29d6c0ab295b93141bd422e8bae7d296ea2ed"
    },
    {
      "path": "frontend/src/views/student/PhotoSessionStudy.vue",
      "sha256": "02cca2b591ebd068b4077cb7fbac06a99f845f6fb8a906bc2b56eb19c50f6496"
    },
    {
      "path": "frontend/src/views/student/PhotoStudy.vue",
      "sha256": "b2f42e3853460b7d466ab22315a3cdf26f1edbf0344495eb058e545792733668"
    },
    {
      "path": "frontend/src/views/student/PhotoStudyEntry.vue",
      "sha256": "abeb8d4190bba0e7080054b3b0063a65eb4a1c2e8e1afd10e09a9f7cc4fe5646"
    },
    {
      "path": "frontend/src/views/student/PlaceholderPage.vue",
      "sha256": "80dd323f028fa2b9db0efa5571d90b2f244fd9d15cd3aadb81e3253286bb6bf5"
    },
    {
      "path": "frontend/src/views/student/Practice.vue",
      "sha256": "0ac872144b3d1c036f04fa4a5914437e1e970ce108503681860700ddb509506a"
    },
    {
      "path": "frontend/src/views/student/Profile.vue",
      "sha256": "6d7a5bb784e344c52b56c03baf25d1e79139c46007d0ab205eb7fb9f8bf08f63"
    },
    {
      "path": "frontend/src/views/student/QuestionLearningTheme.css",
      "sha256": "adcaa2041ce19ad2cd4f32f03cef3ce9bdeab68ec983063ffbd4a12f800b1eaf"
    },
    {
      "path": "frontend/src/views/student/Report.vue",
      "sha256": "3db7c1eecc3d750a3033d14e896eb7e77c7e21d5299bad01153673ef774f63a1"
    },
    {
      "path": "frontend/src/views/student/SelfDirectedLearning.vue",
      "sha256": "f7f9d2ce27975dc2b82e772d5844e8320c8cf8943d2e53e5213339577efda920"
    },
    {
      "path": "frontend/src/views/student/SmartPractice.vue",
      "sha256": "bf5c5728bb2f4b4e0cc3e46569c0586fcd7500c175f995877b6d3514af9a9b11"
    },
    {
      "path": "frontend/src/views/student/SpecialPractice.vue",
      "sha256": "00c60aafba9159839e50e23467e044b1e7da8cc41b6e7ce029e887f7c06a4a8f"
    },
    {
      "path": "frontend/src/views/student/StudyAnalysis.vue",
      "sha256": "4e3a2d6fa5ca0c05b6c3feca23e1ddf5e1ca395ec67baab78ed6517d754f44a5"
    },
    {
      "path": "frontend/src/views/student/StudyRecords.vue",
      "sha256": "9df5f62e50687d87cb4d794d221d02baebd8585715935dabe0746b93d40225d5"
    },
    {
      "path": "frontend/src/views/student/SyncPractice.vue",
      "sha256": "d617b0a50c93473bdf134b1864ff6a913df96459ea8593bc695cb8d7b01fdf70"
    },
    {
      "path": "frontend/src/views/student/TestCenter.vue",
      "sha256": "7c7836158c54834f762a2a269bb57b48ee6926acb9b58b79abc0cc4dd962737b"
    },
    {
      "path": "frontend/src/views/student/VocabularyCoach.vue",
      "sha256": "8af4eeb7fed1121d019b73dd7695cf2c594092dfa586bdfd1b30dc16809d0d39"
    },
    {
      "path": "frontend/src/views/student/wrong-question-coach-workspace.css",
      "sha256": "2848bf98e61eed5df789b5ef63d82f2d3be97976f6a023834f4ca019df658756"
    },
    {
      "path": "frontend/src/views/student/WrongBook.vue",
      "sha256": "f143585eb275f2be8606e0b2f3ddb712b469ec5a493a10c31d2916e9be08ce4a"
    },
    {
      "path": "frontend/src/views/student/WrongQuestionCoach.css",
      "sha256": "22ca101c755227320d50fb34e95f9f56da78780f4cd372d24aa59c6d0492dd50"
    },
    {
      "path": "frontend/src/views/student/WrongQuestionCoach.vue",
      "sha256": "4e128abf9dac5843c74801c5957c32a5d60d9d02fd39675c832acdf3d4cde78c"
    },
    {
      "path": "frontend/src/views/teacher/Analytics.vue",
      "sha256": "378086f5a60ad8b0f02c28c26e67a22ca6a6f3063e1703d61d6b818f42e53840"
    },
    {
      "path": "frontend/src/views/teacher/Classes.vue",
      "sha256": "e375ff3f051b1d5faf7bef52cd54b451a7680d05ddf78470480d1657d88fd44d"
    },
    {
      "path": "frontend/src/views/teacher/CollaborationReminders.vue",
      "sha256": "9ca4df4da7c142369d6a849a925c22a6bfdf48f6760a1f391fa6f7ca1527c57f"
    },
    {
      "path": "frontend/src/views/teacher/Dashboard.vue",
      "sha256": "7f903d25b07d2d599bb57e0f37bfb3abdc65556348aacccb12f0674f7af69ef0"
    },
    {
      "path": "frontend/src/views/teacher/KnowledgeBase.vue",
      "sha256": "167826783111daf2030c1b0e5a819caec63729fead493e63e20bff177f0993cf"
    },
    {
      "path": "frontend/src/views/teacher/MyClasses.vue",
      "sha256": "2ef1f4fe98d2afa40f1fccee0aaeee9a83e48606140e412d494e0e76d1c49c3a"
    },
    {
      "path": "frontend/src/views/teacher/PaperAssessments.vue",
      "sha256": "6702bcf819620ce20ca1ee80ff045ac2be24806bff4259a16cf05c81466dc019"
    },
    {
      "path": "frontend/src/views/teacher/Profile.vue",
      "sha256": "bcb8362020ea4051646e45ffb04d5206e3e1b64229604cbbeb5e82fb6da01f58"
    },
    {
      "path": "frontend/src/views/teacher/Projects.vue",
      "sha256": "c58312cf62e8a7ea2b63efc0c29a2147a6199f2f7ed604922deab5333d0518bb"
    },
    {
      "path": "frontend/src/views/teacher/Prompts.vue",
      "sha256": "5c11540c64447f86ca657975628d47a8eb9b39eb36b9f9bf5e2f1e3b2e5faffa"
    },
    {
      "path": "frontend/src/views/teacher/ReviewDetail.vue",
      "sha256": "51aa5acb4e29d51ec15327e8ad7940f685e8311df0894bcb3e55dc8629798a4f"
    },
    {
      "path": "frontend/src/views/teacher/Reviews.vue",
      "sha256": "989bb920f4d2a45019afbe1aa95c16fa1a2b697e0a6c0aff4641b4bb7332ad7a"
    },
    {
      "path": "frontend/src/views/teacher/Students.vue",
      "sha256": "e4099f5624ddb293f5f5fe396402b83cb6f8bf90fe789783a413d11c365b5e46"
    },
    {
      "path": "frontend/src/views/teacher/TaskRecovery.vue",
      "sha256": "742944779bfbe9ace39d56b60f2fa974fab4582f8efe4878d0f0897a4da08f55"
    },
    {
      "path": "frontend/src/views/teacher/Tasks.vue",
      "sha256": "031885600d9da42fae1fe52112b97a01e3a744d760d6ead8a8e40d273ee0307e"
    },
    {
      "path": "frontend/src/views/teacher/TestManagement.vue",
      "sha256": "589f9cf75158a075d9963aec40e6eb353cee61b76504beaa5a71c604601b2183"
    },
    {
      "path": "frontend/src/views/teacher/WholePaperBatches.vue",
      "sha256": "946a932c92604db92b964019e9cfc812b462955c041b332605db9fd87a495803"
    },
    {
      "path": "frontend/tsconfig.json",
      "sha256": "69cf35d1ee7dc6917c93da146297bdb2fa54fc7de691cdf2851412afffbab519"
    },
    {
      "path": "frontend/tsconfig.node.json",
      "sha256": "a15b1627104f20696a152c602c056bf41c4892e4e72729262e42f05519d75576"
    },
    {
      "path": "frontend/vite.config.ts",
      "sha256": "a58c8396f16a261f9e3acbb23c064b9550971b5be52079238f5ed2a8d43c25d2"
    }
  ],
  "changed": [],
  "fixtureFiles": [
    {
      "path": "browser-paint.mjs",
      "sha256": "b7e751917b9167300a80626a9599af57dcbfbdc1eb40a92b2210c5537a4f4e50"
    },
    {
      "path": "browser-paint.test.mjs",
      "sha256": "c67512270fb3c3e8f206687011878b5a1c84740706eef5533ca003b621ee861b"
    },
    {
      "path": "browser.mjs",
      "sha256": "3e6b206a80d5822e373ece0d49590fb31882fb97cf6c2695040b3aacf1ed5135"
    },
    {
      "path": "cases.json",
      "sha256": "c1b36f6b173f19333068c476d94b5e31f122d3a3524ce286a5d006c0ee917433"
    },
    {
      "path": "freeze-snapshot.mjs",
      "sha256": "8631d44e48dce709e87505dcc4f8c05c9acbfba19179c0a0b5f36242a67b70bd"
    },
    {
      "path": "instrumentation.cjs",
      "sha256": "f3e570e04c92e270eb79f045fac70ccaca3343c35012083a7b7be30e13bac657"
    },
    {
      "path": "isolated.sh",
      "sha256": "5f0ae48e6c1172f47387ae10ab4b01a7d868d4e649a45ad43f69b1db09d33fd8"
    },
    {
      "path": "model-observer.cjs",
      "sha256": "e3d2e81a0d24362afb645de2a62288704163041fc8e55e2e07cd3e4d988616e6"
    },
    {
      "path": "model-observer.test.cjs",
      "sha256": "bdbc22a5015097cf8fe64f7b3fc3fad55fe6d57871a8eb002cfb23a143314289"
    },
    {
      "path": "prepare-snapshot.mjs",
      "sha256": "7a660dcbe91c88792329678912e470f14e484af910ce104f8c180df6819cf81e"
    },
    {
      "path": "quality.mjs",
      "sha256": "f74c6c96ee9626b76f825125a53c943f8d720e9f8d8c37c10e9867fec2b81e84"
    },
    {
      "path": "reference-answer-audit.mjs",
      "sha256": "83999605b9c5d86c95adccaca8f32d1a735ff965340be9ccf6bddb3d6f53e06b"
    },
    {
      "path": "server.ts",
      "sha256": "5edd47420dbadf89254bbd6019874b046a2b2a4179a043783f98721aed54f149"
    },
    {
      "path": "smoke.mjs",
      "sha256": "61958f5756d804dcaf999f06c34e02a5924ff1994469953a2c5e7b145234fd91"
    }
  ]
}
```

### D 原始完整 snapshot-manifest.json

<!-- evidence:snapshot-manifest-d bytes:399632 sha256:5cd792379c4da6dc90326a921a74c7c735d12d83ab5748c7ed06f6ddf8e6871e -->
```json
{
  "scope": "Unmodified formal product source; no prototype source/HTTP/state adaptations. Synthetic authentication, model-config boundary and passive instrumentation are fixture-only.",
  "originalRoot": "/private/tmp/xiangyang-v12-final-6696eeef",
  "files": [
    {
      "path": "backend/package.json",
      "sha256": "7c29b9f882b04941c82fc76e34a647fd444d8dcf961421b24f1afdbf5293577a"
    },
    {
      "path": "backend/prisma/migrate-instructions.ts",
      "sha256": "ae1e50c408407b1f66addac8f70fc0d3476b0aa511929c17de72f4d91305df26"
    },
    {
      "path": "backend/prisma/migrations/20260702010009_add_study_tasks_daily/migration.sql",
      "sha256": "2c25b852c9b5414da2238fbf4848c791290b2191504c6ead0356ca8eda292ca5"
    },
    {
      "path": "backend/prisma/migrations/20260702012034_add_task_feedback/migration.sql",
      "sha256": "459de5ebb266bb72065497bfe12e739b55c047d93a3f10549b882d551ed02a27"
    },
    {
      "path": "backend/prisma/migrations/20260717000100_add_chat_message_sources/migration.sql",
      "sha256": "b363e02ecd1a62a39d419231124ab433fb61c7379e100ab42747d40aa219b2f5"
    },
    {
      "path": "backend/prisma/migrations/20260717000200_add_chat_message_v2_sources/migration.sql",
      "sha256": "ac9582a1d1fd35d1c8dbf095a27e66c55faabe77084774482cdc7d873c0242e8"
    },
    {
      "path": "backend/prisma/migrations/20260721000100_add_chat_message_feedback_v2/migration.sql",
      "sha256": "58bd37c0f94e78ef37025ab1d37cde67a112a506c4ee19c89f11c55684b7dd55"
    },
    {
      "path": "backend/prisma/migrations/20260724000100_add_feedback_correction/migration.sql",
      "sha256": "0078342ce0909fd084bd7080f4d2171941b52a30222680f3e4061b44f75928f1"
    },
    {
      "path": "backend/prisma/migrations/20260824070000_add_learning_evidence_records/migration.sql",
      "sha256": "875045925ca78f261c24e9789a40cbdcb039f2b22aa04a0753d78a92c52f5d1f"
    },
    {
      "path": "backend/prisma/migrations/20260824090000_add_learning_reminders/migration.sql",
      "sha256": "8e4250233ed5d79c392989145e903fa104c27bdfda9f3153037086bbd8bdd13b"
    },
    {
      "path": "backend/prisma/migrations/20260824100000_add_learning_event_outbox/migration.sql",
      "sha256": "34ab053759ae164752d2c252d70250087897cbac939cc5d11e26efb61af90183"
    },
    {
      "path": "backend/prisma/migrations/20260824110000_add_learner_insight/migration.sql",
      "sha256": "9f930fe9bca03665d4bd4f727a48916f2586a75ed1bc8e1ebc2c603bc3bf681f"
    },
    {
      "path": "backend/prisma/migrations/20260824120000_add_guardian_relation_lifecycle/migration.sql",
      "sha256": "875ca498ce30f13d928647b5e20b731c38fbbd7ba0a50504b91280e2cc20f90f"
    },
    {
      "path": "backend/prisma/migrations/20260825150000_add_teacher_task_publications/migration.sql",
      "sha256": "d6f4612e1f3b111432d56b33c35d5c6cbe91b67ba6f05d7b09ef33189d5471c8"
    },
    {
      "path": "backend/prisma/migrations/20260825153000_add_teacher_task_guidance/migration.sql",
      "sha256": "7a65e642aa87d7b25472ed0852699b7a99897b36ce2780b91329c4bbf8e4134b"
    },
    {
      "path": "backend/prisma/migrations/20260825160000_add_teacher_task_feedback/migration.sql",
      "sha256": "1b744ff02f3ab509ce93eae59090a0081208a74eb93ba8d93b34266013d7ced6"
    },
    {
      "path": "backend/prisma/migrations/20260826190000_add_learning_plan/migration.sql",
      "sha256": "3fac624b861792be176a0d37ce6881abaa5bd0c190dc12f9ca55a5f5ceec74dc"
    },
    {
      "path": "backend/prisma/migrations/20260827100000_add_paper_assessment_attempts/migration.sql",
      "sha256": "49f9667e252ba3ceee46baaef0fca5aa0a358395e4fe160310eb6a8c32ce1e5b"
    },
    {
      "path": "backend/prisma/migrations/20260828010000_add_learning_rounds/migration.sql",
      "sha256": "99b98051d4ed05ca84fb37b3fd4f2d51a0b67ba22c5d10a36f14ecba3a265cf2"
    },
    {
      "path": "backend/prisma/migrations/20260828020000_add_guardian_family_agreement_page_snapshots/migration.sql",
      "sha256": "58afeefb8aa27cfc6554e8a28b6bbc5bcd01d30b1b81f4904c592d01a26f97d1"
    },
    {
      "path": "backend/prisma/migrations/20260828030000_add_parent_learning_calendar/migration.sql",
      "sha256": "3b9ad203a56f8f35627dfd35aeb7a4ea7ccd4e8ae291204bbba19ad34d2a4d67"
    },
    {
      "path": "backend/prisma/migrations/20260828110000_add_document_versioning_b1/migration.sql",
      "sha256": "9d72cb42aeb104ee5e7c6381e5942f01f24014726b61c364b126e0e2037bdea4"
    },
    {
      "path": "backend/prisma/migrations/20260828120000_add_document_version_root_compatibility_projection/migration.sql",
      "sha256": "7a60ff346d6dcfc3c9575273696fc72ebb30e210b5725b7696f630a6fb0ec729"
    },
    {
      "path": "backend/prisma/migrations/20260828130000_add_document_version_write_cutover_receipts/migration.sql",
      "sha256": "aa7186ec6f5ffa6e381caa2a286d945076ebd848b8c7ab97d72d3e4e1351790b"
    },
    {
      "path": "backend/prisma/migrations/20260829010000_learning_asset_owner/migration.sql",
      "sha256": "2fce06ded1052d377ffaf4a6f994b631dd09eb8b71a59bedc75312fb7038e040"
    },
    {
      "path": "backend/prisma/migrations/20260829120000_add_course_content_scope_bindings/migration.sql",
      "sha256": "79f18b6c531126545ef4cc7ccdf053157200aed59c692cb761ddc1b5cf9c372e"
    },
    {
      "path": "backend/prisma/migrations/20260829130000_add_teacher_intervention_v2/migration.sql",
      "sha256": "e7c8520c6877bb315c3c732521f2ccf6af192dc7fdebedc1f2a5469c8726dd9d"
    },
    {
      "path": "backend/prisma/migrations/20260829140000_add_teacher_task_batch_worklist_v2/migration.sql",
      "sha256": "87449d6ff04228a0a9a29b4962ba9e5fc1d31ff1680ec92dd94fb0aa682ffdca"
    },
    {
      "path": "backend/prisma/migrations/20260829150000_expand_periodic_learning_summary/migration.sql",
      "sha256": "7573efa7c081b8ec62883388d088ff90453d675914cbd07851abcf20fb9e3419"
    },
    {
      "path": "backend/prisma/migrations/20260829151000_contract_learning_evidence_stream/migration.sql",
      "sha256": "9abc5f057304c58c0f5d8c030ebc2ff698293abbb6c3cd6c6aebfda64ce77d74"
    },
    {
      "path": "backend/prisma/migrations/20260829170000_automate_periodic_summaries/migration.sql",
      "sha256": "55ac7111f774db4fc7a443687b2b2ecbbae3f57da6e9540ae02a0a2720dc1df0"
    },
    {
      "path": "backend/prisma/migrations/20260829180000_add_periodic_summary_student_notifications/migration.sql",
      "sha256": "7f28d360ae55115c1980106e49719264a8d2e3aba4f9cada189d2dee0448563c"
    },
    {
      "path": "backend/prisma/migrations/20260829200000_add_collaboration_reminders/migration.sql",
      "sha256": "685b230d0c23512ae97c16fb237af7dc189ab4c8b53104308d5b5053b5e65519"
    },
    {
      "path": "backend/prisma/migrations/20260829210000_add_guardian_guidance_cache/migration.sql",
      "sha256": "5362acfafa6719f11ef87c6896d4169c3f6885b074dc2939a782fce9136a0db8"
    },
    {
      "path": "backend/prisma/migrations/20260829220000_add_reviewed_question_supply/migration.sql",
      "sha256": "7db519f4838c5ed0bc4f6560c226ec43f4722379515b70deb2c989dae9cf8ecc"
    },
    {
      "path": "backend/prisma/migrations/20260829230000_add_class_teaching_review_jobs/migration.sql",
      "sha256": "21d28e0103364d3ffdeab96c3aa0ae10f4eb21d43f28acac4d7851e0c0775e28"
    },
    {
      "path": "backend/prisma/migrations/20260829233000_add_class_teaching_review_job_leases/migration.sql",
      "sha256": "d36a7c46bd4c8735c3bf94cc1beb034e0c49ab71c9105446ee52ba96509c9653"
    },
    {
      "path": "backend/prisma/migrations/20260830000000_add_paper_assessment_teacher_scope/migration.sql",
      "sha256": "788eaa9aeca29567a133d1967d0bffd0b360f46b768a655bb912a149fa0d4640"
    },
    {
      "path": "backend/prisma/migrations/20260830010000_add_learning_round_micro_assessment_snapshot/migration.sql",
      "sha256": "d7d8114343b9de82507ea1252692697e59d5db2793397651cc7acc4e3b4558b4"
    },
    {
      "path": "backend/prisma/migrations/20260830020000_add_learner_activity_identity_index/migration.sql",
      "sha256": "dd34fbebcdef956d2d177a2a75890d7acf1b19c441989720c04613e340c61437"
    },
    {
      "path": "backend/prisma/migrations/20260830020000_add_learning_round_low_score_recovery/migration.sql",
      "sha256": "f6ab59c666f7b3f83d69644ce0379d45452d4c83337f5f829a0efbeb8849b922"
    },
    {
      "path": "backend/prisma/migrations/20260830030000_add_learning_round_stream_journal/migration.sql",
      "sha256": "f5e28800cbf8d17ff879d3dce520e9950f585ca7e236ed3c9a7a89404166161b"
    },
    {
      "path": "backend/prisma/migrations/20260830040000_add_learning_round_stream_participant/migration.sql",
      "sha256": "ea8e938a4520430c12ceeb761d08a3aa4851ba1919671c4b684303b4f2b07a6b"
    },
    {
      "path": "backend/prisma/migrations/20260830050000_add_identity_account_mutation_receipts/migration.sql",
      "sha256": "99fb06c3381e2a39b693a45a37c9ce6b6f32f491756f0d916bfcd6c97db0d6e5"
    },
    {
      "path": "backend/prisma/migrations/20260830100000_add_wrong_question_lifecycle/migration.sql",
      "sha256": "f9dcce35765061f49b8f13330857003c106cdf3c77fdea60ddfd2ae96f5f9f0c"
    },
    {
      "path": "backend/prisma/migrations/20260830110000_add_learning_round_wrong_question_source/migration.sql",
      "sha256": "3d5f257101f79a7209a0aa3df93683b458755009cc2b77b25087e99a943425d3"
    },
    {
      "path": "backend/prisma/migrations/20260830120000_allow_multiple_wrong_question_rounds/migration.sql",
      "sha256": "441959072365d445ad9c93b54d44b3f66921b5c34f07371eaf5495b866b8b460"
    },
    {
      "path": "backend/prisma/migrations/20260830120000_allow_teacher_task_assistance_rounds/migration.sql",
      "sha256": "880e80e946cb7a46f53da606ace238095d6d6119a3498a58200220ce9ed1067e"
    },
    {
      "path": "backend/prisma/migrations/20260830130000_add_class_teaching_review_automation_foundation/migration.sql",
      "sha256": "f8c19fcef7c6ebd615262492cddb24ee93649c8cc736d8f88a84232ccfe23aac"
    },
    {
      "path": "backend/prisma/migrations/20260830140000_add_reviewed_whole_paper_foundation/migration.sql",
      "sha256": "f4d2fffa3f108128533992de430ded18bcf60182accd2a64c5c75f9847a93551"
    },
    {
      "path": "backend/prisma/migrations/20260830150000_add_system_class_roster_eligibility_receipts/migration.sql",
      "sha256": "1cbd2b4ea19480eec4650b883333ebfc6438aecaa7cf3679c6cd4f3ba8388d2f"
    },
    {
      "path": "backend/prisma/migrations/20260830180000_add_class_teaching_review_cursor_observations/migration.sql",
      "sha256": "109da8c85c7461f8644f4d95e6f7e2d574db9704d02d5bda2bcd93db88d57a5a"
    },
    {
      "path": "backend/prisma/migrations/20260830190000_add_paper_assessment_batch_foundation/migration.sql",
      "sha256": "4575dd81795a4225ee521e4063681a40369cabe39bcc6cc2d26f4e079ca480ad"
    },
    {
      "path": "backend/prisma/migrations/20260830200000_add_class_teaching_review_teacher_notifications/migration.sql",
      "sha256": "ed4b42f6dedcc1cad65185589022a21ca44bbfff69a2a6c84148cf63f67fe106"
    },
    {
      "path": "backend/prisma/migrations/20260830210000_add_reviewed_whole_paper_ocr_page_blocks/migration.sql",
      "sha256": "7b02f0e71f1ef57ebf15ac501c86abea274ae437f0681a4435059b36bd0e9b07"
    },
    {
      "path": "backend/prisma/migrations/20260830223000_add_teacher_paper_batch_permit_foundation/migration.sql",
      "sha256": "224805283b943e7a5ab26b6df742b2d458268426b3bfc757c711c7034cadc4d1"
    },
    {
      "path": "backend/prisma/migrations/20260830230000_add_reviewed_whole_paper_manual_revisions/migration.sql",
      "sha256": "1a3b644bc5d6d8d1538cb875f71de4103f2da9a6dc455245cfa0ec6ac32d75d4"
    },
    {
      "path": "backend/prisma/migrations/20260830310000_add_question_authoring_phase_a/migration.sql",
      "sha256": "29e1f68ae528463fdbf36b657373e4ea89b454a03333f2926902064df840ce64"
    },
    {
      "path": "backend/prisma/migrations/20260830320000_add_reviewed_whole_paper_batch_kind/migration.sql",
      "sha256": "ec2bfed27c3a6160dfee64e9a1ddcd9e9fea334f8dea44416663f01c51b105d7"
    },
    {
      "path": "backend/prisma/migrations/20260830330000_add_question_authoring_draft_receipts/migration.sql",
      "sha256": "164ce131ec762b394ef3cedc4e4894fb27219de7ce883f4d75ee318de12efabb"
    },
    {
      "path": "backend/prisma/migrations/20260830340000_add_tutor_quality_feedback_foundation/migration.sql",
      "sha256": "665efe2d7d124da577685c41bc5d0b1f916e3ab8bd2dedbc9dd1130bd59c8b83"
    },
    {
      "path": "backend/prisma/migrations/20260830350000_add_tutor_quality_review_receipts/migration.sql",
      "sha256": "ce59f5b1c28e5a6ae25fd5ada382ba88bd3655b22c889c1d3f2ae9c9d92281a6"
    },
    {
      "path": "backend/prisma/migrations/20260830350000_grant_teacher_question_create/migration.sql",
      "sha256": "92d9b790c2c460cb0ad53d7e3599b18add5512b4e009aba2e628e3df97a787e4"
    },
    {
      "path": "backend/prisma/migrations/20260830360000_add_class_review_job_recipient_snapshot/migration.sql",
      "sha256": "32529c638711015ca93ec4efacad0c8890794c888a07efc4009d39619a92831a"
    },
    {
      "path": "backend/prisma/migrations/20260830360000_add_tutor_quality_feedback_submit_receipts/migration.sql",
      "sha256": "dd0deb4c0fd5ed91487652bf4a2c9f8f33fad249a762ae9c6b4f086c3437b987"
    },
    {
      "path": "backend/prisma/migrations/20260830370000_add_class_teaching_review_refresh_event_inbox/migration.sql",
      "sha256": "bf5fbe9775722dc0be67052281432950068b62133a35cfc72fe94be0e5c05afb"
    },
    {
      "path": "backend/prisma/migrations/20260830370000_add_learning_round_task_bindings/migration.sql",
      "sha256": "a38af94162815590382be63573321135a876810b7df07243456d327e21875bbc"
    },
    {
      "path": "backend/prisma/migrations/20260830380000_add_reviewed_whole_paper_question_snapshots/migration.sql",
      "sha256": "9bb0e7ffccd710fd5220711ebd300abcd7def9d934011b4e9df5f9dc8850bdf4"
    },
    {
      "path": "backend/prisma/migrations/20260830380000_extend_teacher_paper_batch_permits_for_whole_papers/migration.sql",
      "sha256": "55eafd5553894ab6924a5737748259e5122d7676adfe95d9255eaba557171b21"
    },
    {
      "path": "backend/prisma/migrations/20260830410000_add_whole_paper_batch_grant_lease/migration.sql",
      "sha256": "41190e3f1b2b3e528f783d33a243d846df9e66c05356b0f7a3c3fe1618611ffa"
    },
    {
      "path": "backend/prisma/migrations/20260831000000_add_learning_coach_action_round_bindings/migration.sql",
      "sha256": "b517629db68de87d66009ad88c26e23941d053bb2fd66fd5014d56089c399935"
    },
    {
      "path": "backend/prisma/migrations/20260902090000_add_learning_assessments/migration.sql",
      "sha256": "71ff0ba8702d34340a9ef89de7dd61dc387bc08422a7d3e7355be743a9e78035"
    },
    {
      "path": "backend/prisma/migrations/20260903000000_add_rag_rebuild_grants/migration.sql",
      "sha256": "952d3617b1a7bfdddd14bb696246b3e1d811578052a9c004d886af6356e7042c"
    },
    {
      "path": "backend/prisma/migrations/20260903010000_add_knowledge_document_processing_jobs/migration.sql",
      "sha256": "4d5d053d1b702c6001853a8454ed76de0ca9c7427f93a3283d66cfae63fb7510"
    },
    {
      "path": "backend/prisma/migrations/20260903020000_add_document_version_quality_reviews/migration.sql",
      "sha256": "4bc2ecdea3ed44459269b32e59fdd0dcc8eea47c761785d8cd10420037da58d7"
    },
    {
      "path": "backend/prisma/migrations/20260904120000_add_class_teacher_subject_scope/migration.sql",
      "sha256": "180acbfb83f3d07a59b227e2e3471eea09a94b74f56903095191c52ac31799d9"
    },
    {
      "path": "backend/prisma/migrations/20260904130000_add_teacher_task_question_previews/migration.sql",
      "sha256": "86e8a36a824b856fedadc78e31d5a6151f6aed18bfc12fe425e2241e513a8b17"
    },
    {
      "path": "backend/prisma/migrations/20260904150000_student_uploaded_wrong_questions/migration.sql",
      "sha256": "d6896952385b352d77cf04612026d0fd1600e78e1fd43015257086ab87c71f29"
    },
    {
      "path": "backend/prisma/migrations/20260905120000_add_chat_instruction_version/migration.sql",
      "sha256": "b541d2ed575b2cae57f92aa5f5417d35b9564d0faa25078ad11d8b108f37855a"
    },
    {
      "path": "backend/prisma/migrations/20260905160000_wrong_question_coaching_state/migration.sql",
      "sha256": "e47c0828bc33d54f4b0575f14405b616dc49cb16e8be16d364d995970edf2feb"
    },
    {
      "path": "backend/prisma/migrations/20260905170000_add_lesson_five_step_learning/migration.sql",
      "sha256": "4ca210adcd409740b14d005a61860a3e35916b93184c8bb2bb3323e7169f5f6d"
    },
    {
      "path": "backend/prisma/migrations/20260905170000_add_question_bank_taxonomy/migration.sql",
      "sha256": "ebfae75bed6414846d60fc3d82f89adb42b549e8af09e104935f2864c83776f0"
    },
    {
      "path": "backend/prisma/migrations/20260905180000_add_learner_profile_rag_evidence_foundation/migration.sql",
      "sha256": "b8defaca9f8a68c0095fe57bc2270f9f2f197f4ccfac1cc94a535624a5824266"
    },
    {
      "path": "backend/prisma/migrations/20260905233000_wrong_question_source_images/migration.sql",
      "sha256": "e659c6aa201a6edec7be80fab432dcec3804ca11b983d9509e818526653ceaed"
    },
    {
      "path": "backend/prisma/migrations/20260906100000_add_lesson_five_step_learning/migration.sql",
      "sha256": "256c2fa240145901f966edb057cc5ec61746748944cd2c5827e340431babb21b"
    },
    {
      "path": "backend/prisma/migrations/20260906110000_add_curriculum_source_bundles/migration.sql",
      "sha256": "d0ab18ace9a102a9738488127c500a0f9538f8ec9177b30a9ce2f54f10e240b7"
    },
    {
      "path": "backend/prisma/migrations/20260909080000_ai_call_metrics/migration.sql",
      "sha256": "6b35d9d56f759f11c6a7b9629ff5a97b03d73c24635a022f86c0c1eaab2804e0"
    },
    {
      "path": "backend/prisma/migrations/20260910120000_student_learning_projects/migration.sql",
      "sha256": "422d86ea0972f668b09db53560006780c3f30016e33ac15cbd7783a4c8ddd538"
    },
    {
      "path": "backend/prisma/migrations/20260911100000_wrong_question_coaching_images/migration.sql",
      "sha256": "aea3de38b868ee775579d4cb7d3042c714d835afb3b7308dbc93f2d1126eff09"
    },
    {
      "path": "backend/prisma/migrations/20260913120000_add_vocabulary_content/migration.sql",
      "sha256": "a95e09e1a0f4c8204a642572b6d41681ec7bf0ca00213d7649da2b09a4b00d43"
    },
    {
      "path": "backend/prisma/migrations/20260913140000_add_vocabulary_learning_state/migration.sql",
      "sha256": "67d2fc6366d5c1160e3d5f2d3d73d8718201a4d068d035ea75cd0e2137fba287"
    },
    {
      "path": "backend/prisma/migrations/20260914100000_ai_call_latency_details/migration.sql",
      "sha256": "d057cdd9dee582829058c1343474955d112e41b76724524b0182585dd86fee79"
    },
    {
      "path": "backend/prisma/migrations/20260914160000_add_vocabulary_rounds_and_direction_states/migration.sql",
      "sha256": "a36c0df1e34ec1af77d28861672cf1f33c3dff352f4a8af1503b952756c54668"
    },
    {
      "path": "backend/prisma/migrations/20260914190000_hide_vocabulary_local_demo/migration.sql",
      "sha256": "c07fc44af8af9ae6fdc2abd310d282199168a67b64e3d5b61e31b84f62ccb891"
    },
    {
      "path": "backend/prisma/migrations/20260915143000_add_vocabulary_round_daily_quota/migration.sql",
      "sha256": "4db3eb9fb659dcdf8cd365ad1bfb8822d44db9866242e13d84ce8fadb69bbfa5"
    },
    {
      "path": "backend/prisma/migrations/20260915170000_add_vocabulary_study_sessions/migration.sql",
      "sha256": "3bf1c055381eaadad8dfa1d28005c194a46b0654d4975ca90f4a73ab4409fe67"
    },
    {
      "path": "backend/prisma/migrations/20260916143000_add_vocabulary_context_hints/migration.sql",
      "sha256": "59907c800e74b2dd5caa68b5723360fff46714c906a7fd425a70582b6ea162dd"
    },
    {
      "path": "backend/prisma/migrations/20260917010000_add_private_mcp_oauth/migration.sql",
      "sha256": "d41d095ea465a38fbadc6117aca0d95369d964753de5cb69fe072f6936deec02"
    },
    {
      "path": "backend/prisma/migrations/20260920120000_create_rag_namespace/migration.sql",
      "sha256": "42474ade1c4b69caba9440f2e94881d990e2187c80328dd9fd9fc2c7d8ec1e63"
    },
    {
      "path": "backend/prisma/migrations/20260920143000_bind_reflection_card_to_five_step_learning/migration.sql",
      "sha256": "64bb7e80c3326bcfaac6a15681f0d579874dcc2e00e5311e96b10c30b61e49f7"
    },
    {
      "path": "backend/prisma/migrations/20260920193000_read_aloud_audio/migration.sql",
      "sha256": "bbfe7ec27014952ef70147f65cd04041e758595713bfca83c5c1474f21a86989"
    },
    {
      "path": "backend/prisma/migrations/20260920220000_activate_rag_schema/migration.sql",
      "sha256": "2b67b3ffcd9843c935eccd6c39d50c4fe27a64a1c850281bf2b2f939b55efb43"
    },
    {
      "path": "backend/prisma/migrations/20260920220000_activate_rag_schema/scope.txt",
      "sha256": "1dae697777c4a209d438f50fefd8917be94710ac964cd5c0e55f3ebb21494655"
    },
    {
      "path": "backend/prisma/migrations/20260921090000_home_coach_trial/migration.sql",
      "sha256": "b63b3466802be98908efe0a319581d81f60a30e0ce941671bc2fac3e8b5cb249"
    },
    {
      "path": "backend/prisma/migrations/20260921100000_test_center/migration.sql",
      "sha256": "3727020341632a413556d21c44a2d9fb1329da1d3b833a175af071e955c3411b"
    },
    {
      "path": "backend/prisma/migrations/20260921120000_add_product_analytics/migration.sql",
      "sha256": "530f3a2ed889f004bbb1ea1d67ab236ff1883a250ce72f994d74ce1550189ce9"
    },
    {
      "path": "backend/prisma/migrations/20260921130000_add_product_usage_timing/migration.sql",
      "sha256": "ceee2924ef0e5bdebebdf6014e89150f5e5d01c186d85426366e3ca02909f914"
    },
    {
      "path": "backend/prisma/migrations/20260921180000_chat_process/migration.sql",
      "sha256": "150c4ad5509621a8d022056b6b30627e6c2ad5393ba77b17f309f412a2f8af5d"
    },
    {
      "path": "backend/prisma/migrations/20260922130000_add_test_center_product_analytics/migration.sql",
      "sha256": "48f95d4c0899d5b7def11612564a6ad14226bf9ce29cbd484c209737afad47d0"
    },
    {
      "path": "backend/prisma/migrations/20260926010000_student_wrong_question_notebooks/migration.sql",
      "sha256": "6f33a7a09d521976f7fb1bdc280076e150275a833112011b77d47e7c18e884d1"
    },
    {
      "path": "backend/prisma/migrations/20260926090000_photo_study/migration.sql",
      "sha256": "57d327ec995c3be0167b0ffd5b3199f1bed031f450fb05fa45c829a8cbcbc71e"
    },
    {
      "path": "backend/prisma/migrations/20260926170000_vocabulary_context_review/migration.sql",
      "sha256": "d24a8574790fe6df2106364a7b4be8d99afee5bdeed3e3ab339ee667a8e9db5a"
    },
    {
      "path": "backend/prisma/migrations/20260926173000_add_ai_model_capability/migration.sql",
      "sha256": "4a597120ee9d79c1e418e2e2cbcbe85b863128c4aa24cf9fa3b5d9105dd2b8f9"
    },
    {
      "path": "backend/prisma/migrations/20260926190000_add_student_voice_input_daily_usage/migration.sql",
      "sha256": "73a8969aef8b609741b8962ed65e5c9ffbd17075db2e8560fcd25c8530f30d20"
    },
    {
      "path": "backend/prisma/migrations/20260926190000_vocabulary_content_version_protection/migration.sql",
      "sha256": "bfd61628b99c1698a3ecf2fe22de0862a8a358d012d12186769a58b432a77f4a"
    },
    {
      "path": "backend/prisma/migrations/20260927000000_manual_photo_collection/migration.sql",
      "sha256": "0747b89c20076106ec1ee626f15ec3142c2bcec3fa0e73e25d95766905fb7414"
    },
    {
      "path": "backend/prisma/migrations/20260927190000_vocabulary_evidence_demo/migration.sql",
      "sha256": "b6013800d5aa9c4c26ce4c2694a4597c6f2aff1e5a1a8b31f735ded03c4efe0f"
    },
    {
      "path": "backend/prisma/migrations/20260929000100_learning_reports/migration.sql",
      "sha256": "020c7f55b508b64d44baf38c21a359dcc5373c199151f4d54ca6d44e258c4fe0"
    },
    {
      "path": "backend/prisma/migrations/20260929101500_report_candidate_snapshot/migration.sql",
      "sha256": "8b202b2f414465781ebb0ff0b1d5eb9be4a8e631f5740c05199f3a4e07af5336"
    },
    {
      "path": "backend/prisma/migrations/20260929130000_textbook_knowledge_review/migration.sql",
      "sha256": "7a9d1874dbef895e7b887d50cec0ba1e5ca220d89814bc2aff29710e43f4a70b"
    },
    {
      "path": "backend/prisma/migrations/20260930230000_reconcile_course_62_versioned_knowledge_base/migration.sql",
      "sha256": "a5c79ba0c9b9d95bbf34b75d8400f11b6dc2eae15436a7ea7d0449f76527fcb7"
    },
    {
      "path": "backend/prisma/migrations/20260930234500_reconcile_course_62_legacy_chunk_projection/migration.sql",
      "sha256": "1a9db4011f816db03d8d1758338da0891a5094468fc9dd7cac5b83ad3172cbb8"
    },
    {
      "path": "backend/prisma/migrations/20261001000500_reconcile_course_62_live_rag_projection/migration.sql",
      "sha256": "fdd37347fcd0cee6e27052674f9592a1bbefd6ff719a829e9a2f580b7afa28a8"
    },
    {
      "path": "backend/prisma/migrations/20261002000000_photo_question_confirmation/migration.sql",
      "sha256": "c28d5562b314c31d51300e9157fdb5ae7511e1971c0603708d1559e7a66620c9"
    },
    {
      "path": "backend/prisma/migrations/20261002001000_photo_recognition_evidence/migration.sql",
      "sha256": "ce3103dc0edbf21e2cd6af0a54ef8cd28a55d343334c8273620a816e3b71b3d7"
    },
    {
      "path": "backend/prisma/migrations/20261002002000_photo_structure_lineage/migration.sql",
      "sha256": "b61ff2462109455981c3fdd0174b18065b6f75841208b59ea4e3197b1ca66998"
    },
    {
      "path": "backend/prisma/migrations/20261002003000_photo_group_presentation/migration.sql",
      "sha256": "938c17e1f882b370193089ebb16dbc5f72c219b709d2e05834aff0c5a9336cd6"
    },
    {
      "path": "backend/prisma/migrations/20261002004000_photo_effective_enrollment/migration.sql",
      "sha256": "d00099b12ada266956f502d16665b0ef29dd017bd005cb51b80adde8feba787d"
    },
    {
      "path": "backend/prisma/migrations/20261002005000_photo_group_view_state/migration.sql",
      "sha256": "a4679d68802c7bb0f1d0a6285ef76889a1760d569032db5dada468b6f7031d13"
    },
    {
      "path": "backend/prisma/migrations/20261002100000_telemetry_journey_latency/migration.sql",
      "sha256": "4c21a1bc628c3355980da09d7f7b1649f22b4563b5740033a4c3f116e7f6e9b9"
    },
    {
      "path": "backend/prisma/migrations/20261002220000_lesson_animation_progress/migration.sql",
      "sha256": "ee4dbbbba7b3ced639716f035d2602d66c27103a90f5d11a284167fa963ba1ba"
    },
    {
      "path": "backend/prisma/migrations/20261003010000_vocabulary_original_order/migration.sql",
      "sha256": "f9a631913d12378c3be9ff9082133ad7596cbb4a8cd7e706ee0e0bd16d37eff1"
    },
    {
      "path": "backend/prisma/migrations/20261006090000_photo_study_client_latency_trace/migration.sql",
      "sha256": "d87baf171fd1a6bb8882d0c3706c0ff09d502116d6ea123e09f74f0f875188af"
    },
    {
      "path": "backend/prisma/publish-vocabulary-context-content.ts",
      "sha256": "af60feed16e9bec7bc4c0a8fbe581d0880180ade725da7b7fdbf37edc80e22c5"
    },
    {
      "path": "backend/prisma/publish-vocabulary-study-content.ts",
      "sha256": "2a7d995feb064ffcd580766e6bb41f671cb5da958403f0e03f517148ca06c2b5"
    },
    {
      "path": "backend/prisma/schema.prisma",
      "sha256": "871d2e3516f6f1d178695bb4ae6cba67a48f2fdf3fa157a3d9661c428d54dbe5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/10.mp3",
      "sha256": "61f64cf4c67d96aa372bb5851f60db3e905d6763870c521564f0258aed1f5a7d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/100.mp3",
      "sha256": "c913e7242c2a4502f9cbd926fbb8f6941ec57fab9ed318eab31411677da9c44f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/101.mp3",
      "sha256": "2dd86b98d96853cf9a595947d99034a502830cc75ec203f76dd12612fb019a22"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/102.mp3",
      "sha256": "f613eed9e86e5e577010cb51becba04b7464754bd1ca58a2ed6f5213d16a1b8e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/103.mp3",
      "sha256": "e6f0db67f1b1aecd04a29aaecef1f6c74f6cd76844972f7b0e1a6ea91b004aef"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/104.mp3",
      "sha256": "378ce414a9866f12c1523aea09d3048b95f5ff4de08310a656c1009945a371d2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/105.mp3",
      "sha256": "cf2e37f872bb225342cb67713d3d4c92f31b740a43e8204adab60d7673b65f5c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/106.mp3",
      "sha256": "49c9f3b382bd18b91f03d1e8f49f472dc4a134a22d613fbada8f99f9096cca53"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/107.mp3",
      "sha256": "0dbbdeb3fe43066cc4877ed012baffa26cbda89b343c61a19bb5132a1e45e0a6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/108.mp3",
      "sha256": "5a1476c7720ff94df9a25a578d4459d778697b2860473bc5567d7d98285d82f2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/109.mp3",
      "sha256": "4fa83b89959d80112a4f296cf3f34ef731a0763084e4d477c76878a4a0115de9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/11.mp3",
      "sha256": "ecb064841f86b4d9cb8f689481af7ef822c343ec4ea1c1e68d060405b351ecf1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/110.mp3",
      "sha256": "2fe11699f4159851e45d6517b948d7604b8c239959b22ef06f66a0cd7b0ff228"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/111.mp3",
      "sha256": "c8d2bd2a8f6f286036674cc997176a9deecdc2964f295b72b20311e891446a4c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/112.mp3",
      "sha256": "61f7aaf3e8789fd56cd0d7820934ecf67fa2d1ceff898a990d31097890c879e0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/113.mp3",
      "sha256": "b293a3f2854f8c09accaae4a40b9d33d0a7ded09e6ef547599c59ded363c3642"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/114.mp3",
      "sha256": "15f02ff7ccea4068331bab84c2be2bf7b33ecb66f686bf404fb21b745a34924d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/115.mp3",
      "sha256": "213207963f774b0f7f4492e49ba9735087b9fb20596da3dd9d91d97733da5ac6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/116.mp3",
      "sha256": "305ed3ebaf85a53b4b796008452180784d90884d5cc79c7f54da8c6a73b462b2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/117.mp3",
      "sha256": "5751e5675d7e2bec0308cb00f89319feef96234df2ed7865ffc7c3fe0b52b8ee"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/118.mp3",
      "sha256": "f39a85b2d10e2b38aaedc2797d25329caac3314742bd2cf96b2493bad4db9699"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/119.mp3",
      "sha256": "4d7b88070bdd399638079dd2d1dc5c3564d0f01231fe25d8e3b2cffd2afde636"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/12.mp3",
      "sha256": "2dd660f8b4182fe4809077d32094e7701d511d281cece2e2a59609bcbab788ee"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/120.mp3",
      "sha256": "77078721660f41c5e523a9e3ba1519bd32e7406538f803b8e94d2fb9e83a7d40"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/121.mp3",
      "sha256": "b0ba10e2a0250ec1ef4ceeda6b60b31b5d6528632188570d0804ee99f74d9da0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/122.mp3",
      "sha256": "c4e0e68268c0b221aaa8fc80e5886a9f67671a6fe4ce586b843e7e21aa9b9767"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/123.mp3",
      "sha256": "a563c5afce4e3510a2b0553896c1f8513ead652b7b8dee0c4ba4301a67fdafe2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/124.mp3",
      "sha256": "6661050a0496166363c21192029a0fdb6f72adfee7a5db60428fd8c961b01515"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/125.mp3",
      "sha256": "ffa3691bff12fc77d823255a6e5f1a1298938c580b411a099ab2c98ba2b22685"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/126.mp3",
      "sha256": "0182b5be0d632173c6454d36881ebe333699f6fe3342a7e50488bd06c4671b49"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/127.mp3",
      "sha256": "e1c62f89c59cbe9cde69dde2c2cbc0c2b842930ca5dce56f50bd8c213983dc5f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/128.mp3",
      "sha256": "7cf9fd8668e647bf94a3d3d378a0934994e1038872735f6be326ec62eb146c9a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/129.mp3",
      "sha256": "66e203a8ef239eb134945d57d20fa7ba9c3ce4bef25d324031131725ff28c6a4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/13.mp3",
      "sha256": "3fcf7221682eedffe695b1e4699eca9108c27e440e1593905966dcc36a2f7c0b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/130.mp3",
      "sha256": "5dad9af5ba8a0f1f3b9fd1dec4a1a8e5eefa6db19c8128ef83e1b6adaa45cb26"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/131.mp3",
      "sha256": "4391a5d93e3946c5ea5fe74fe6b4a469021723f01f5aee171fb1f00e8ec0ac37"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/132.mp3",
      "sha256": "3b78ff94cbd7a35ee6d6f5c0c1ddca907e2ab80e431526c9994a0ee5d5cfe4f8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/133.mp3",
      "sha256": "be703025cc0124a75118375882711134dca111e7dcba16c18a7f89f60a258761"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/134.mp3",
      "sha256": "b44125e06f3e9cfab27a522dd0342c9c410260a7178d2a984cb61f991321a864"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/135.mp3",
      "sha256": "cf8ed58dbf94b4aaa4723c4e5e7c6372fd16747ca37d184c34131da81e53a92b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/136.mp3",
      "sha256": "592507dfe601d4f0c494e69d9350933ca503e564ac09c881dcc0dc87d4ff9830"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/137.mp3",
      "sha256": "8f6f4cad0df067e5ecc7b5b4342ce47f45da4e4df6a5aaea998e4733ee06d913"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/138.mp3",
      "sha256": "010e5e80ed8f8dd43236b07e6f9227a9154b827e2b3b1dffc2b0de331d394fea"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/139.mp3",
      "sha256": "fc040bd79eb0b555214fd0a806da1e5c3e4817bd6156046e89520546bbfd05e6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/14.mp3",
      "sha256": "b330f6340bb58d718d46f8a98f150a657dc144585bd94a4dbdc9c6954debf8e4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/140.mp3",
      "sha256": "8654da9320e1c52fd7ab941609604543646daa0aa426307e41a2f6685539cec3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/141.mp3",
      "sha256": "daf9cc9f3ec5ff86be2d943e9f8c17631ad85417d9acef220b6e6647754d1b58"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/142.mp3",
      "sha256": "850afd22b58e93bac4eef7d0e0457c752315eb3750bba748cec2f7d64eeb4fe3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/143.mp3",
      "sha256": "f3436bec193c219ec9229ba1cbb0cd210c6214eeabffaf6731e72b9bf890ce6e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/144.mp3",
      "sha256": "196ba2d699d74124fdc48e2435ba88a464a620d3e0029d9b2969d1df6c5b3a4e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/145.mp3",
      "sha256": "f2d9ab53aa6d0ffe6e2e761e88fc7c7ca5e9abc4e15a825c742a2420e42ec116"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/146.mp3",
      "sha256": "74c2cfc92222d03f0e0e3c3f1c73f16c1aa67ff0dc5a08e831f124418063892b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/147.mp3",
      "sha256": "b9eeb531b62322290606f491ca19e2e83751381c220fe5b385f64cd0e1f82047"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/148.mp3",
      "sha256": "8792889bb44472e78120d117302ac880c829b2ea66c0e2852b48a9471eef1387"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/149.mp3",
      "sha256": "c3336cab4878bc6c62604a5afedd2938a15c33d283ce8a87b443f286fe0a48df"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/15.mp3",
      "sha256": "4462960344c6902ffd031ca34d14923d39ffe3bbc6f38a03017e1aa2b972ac65"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/150.mp3",
      "sha256": "09ad174efd6fc43b9de52128c56a32c81aad09ed2e10ec795990b602df841c8a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/151.mp3",
      "sha256": "566abeac2fbd3453e413cba7a0a3db3b5b60467efdc3524b913991619f533369"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/152.mp3",
      "sha256": "572d7de0cdd68bd622ff0cf4e6d7164f766f72064bc944134d3ac4d09bbe8a97"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/153.mp3",
      "sha256": "fb67a2225c6857f9261b82d8dd479e328a7f855d7cd32d07f889c31909d87b2c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/154.mp3",
      "sha256": "72250fcb32427678ea8788cd2d8321bf31d18205f61aac410f7bafb0a45bed4f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/155.mp3",
      "sha256": "bf463db60b2d830b6d9954a969467b1117b0728c387525cae55bcb7381747611"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/156.mp3",
      "sha256": "02dc381abe0a29dcba690229f9451fbcf02c8c6cda3939d0ffa62b94396793d1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/157.mp3",
      "sha256": "d5b0bf72d56314cb33172699a2b8f5dff67d4d0e15fd3f2abfe07bb55ac940c6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/158.mp3",
      "sha256": "14d86aa45f188b8d85776cd7cc74a91fcb0d7b2d58bdee8c20272b2673c80b63"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/159.mp3",
      "sha256": "476633be438663ef4f2f8dc92b6211970488dbf04afff10482ccb4ffb12fc7af"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/16.mp3",
      "sha256": "b20f628e6ec4d397ad34f7951698f2c8483632631017bab244fa481d0aa6188a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/160.mp3",
      "sha256": "ce1a9c55ee4d889be4d879c205b212409fc254d29a6acd895116256ee0093c2b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/161.mp3",
      "sha256": "b2629ee088d918d7017d994148275ec644e4af69d91fb3d4d14e77163dbbef18"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/162.mp3",
      "sha256": "8fd64d2b9c1714c876db84806e8b65218e1f2ce1e4cdc1a7d445e0e9da722d26"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/163.mp3",
      "sha256": "1f835a5bc90cd9faedad4c018798bc02d756995591fee651c1cd56d3d63d4391"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/164.mp3",
      "sha256": "662132a3f6d7fb44dfddd5014078cebff770b525ed08dc39d7ccc5ad7521498e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/165.mp3",
      "sha256": "9b72b48f66cee4e03b59d09d2d5822e0087dc27da23dfa3c0cbaa1f6d84897ed"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/166.mp3",
      "sha256": "74e964d95c99e8e46bf7b8001d4db6f653c2756e883c5a0783512fd17667c782"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/167.mp3",
      "sha256": "4e42ebfd02b1e69d60185c2ffed759fd4018f62a92529353c80703006e47e2c1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/168.mp3",
      "sha256": "9e278dcc27c4d1da0d90c613ce8957a3d81045e6cf472e11aaf9ed891ee70a8d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/169.mp3",
      "sha256": "8e29984849537666bf633242265770abdb31453c0a1428689cdcc70620971a2c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/17.mp3",
      "sha256": "cba59bc5de5099dca69d5cabe5c2b94804f298802d4400f73a64fedcc3b92022"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/170.mp3",
      "sha256": "fa80ef681bcebf62debce8530b436992d22b9e72c4a4a75bc6a6eb9b9329b5d5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/171.mp3",
      "sha256": "b796150231876dd1515a348c6cf64069c32d83b4052b60869a83a644acabe982"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/172.mp3",
      "sha256": "aa7a09ec665e68932f8e74bb131371604b28431212220ccd5a815603252999f7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/173.mp3",
      "sha256": "b40d9ebd33501e2a4a835baa0f5ba00eaa538dc350d5c8fd387fc883bb0ef5b0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/174.mp3",
      "sha256": "8d269143d96eead08b46babe93163eecc679418dffd2a97790b5c0706df6241e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/175.mp3",
      "sha256": "1eda63376825c6ae4cf84f621ebf45e6cdb80cedfcb769244a26c1ada2aeef1a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/176.mp3",
      "sha256": "eddb263b1ae79463488df2b4ef9b661674f6d5e7eca3fc3814d0d5722e1378ba"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/177.mp3",
      "sha256": "24576491aa86fc3014800516ce19fe6ab1e541e831cbec2cd785ff83db2c8ea7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/178.mp3",
      "sha256": "a0e60d3576f6c22a241c9d353c6521daf1df01ab5ea09e8faa2eb9d03258c40b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/179.mp3",
      "sha256": "18cb83c59c25c4a83430f4dbdec2490eee7aa7c9bb3d5f3618d32de544176276"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/18.mp3",
      "sha256": "4f906a23c3e6f09e8725b02373c765c02916e0874ab9d00b4987f27a0a2bf3e2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/180.mp3",
      "sha256": "e528a7c31488e18b7df037fc73254ae87c9b7a20a143af7ac45c00219550ac0e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/181.mp3",
      "sha256": "59e418fe754ad01c14502fc3a34038adcb95897c5c4bec0060072f90b104b637"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/182.mp3",
      "sha256": "ee6841a9178ed2299454b6753ff1914f5f691a69737beb5d9bdf4455dc8987dd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/183.mp3",
      "sha256": "2da8605ed35426c3474a78b4b39aa4f2bd4dbffd016b98985f042c10e150ffb5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/184.mp3",
      "sha256": "d48c152dca50f70e6c081fae544e3645840ded018e9ee36e9a4e809c446c77bc"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/185.mp3",
      "sha256": "90724bb38a911645401308e8368a70930badd5861672f81a59206ba1a5152734"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/186.mp3",
      "sha256": "b54d4c87c8ce49f2a08207346a6e09eb3207f42d9b7764b58fd0d0bfeaaf2616"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/187.mp3",
      "sha256": "4e492f966b10a0a8ebeca3950791536959cdc50fd862ff85d175237472818791"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/188.mp3",
      "sha256": "281f7572e1f388bc2b4a515d71482c14c12049e775b23ea168885b9abcba9922"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/189.mp3",
      "sha256": "d01b98441653dd34be9fa8410db20abb9383bee01a5d585c5150a75fbd2800c5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/19.mp3",
      "sha256": "aac69a63b5a27ebd1daaf851b555e08eeec62d80ecb7987f39e1e99aed27f18d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/190.mp3",
      "sha256": "b5862fd17d6c97ab84333acd4d0cc643d47efc1a452b03b01a718dc2ebec929b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/191.mp3",
      "sha256": "05b18628365b3fda1479f26e66792f39907e7c91b0cd248f39fde60fef6e7126"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/192.mp3",
      "sha256": "6ae53f8b6c0244e58dbd90054ce0c0219ebefb82b9f2af8b57a6ce623cf7360a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/193.mp3",
      "sha256": "e39ff6f775c880e373ba49eaec87c9a6ebff93b1022e5f4766de9c695f7656ab"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/194.mp3",
      "sha256": "72ea07e392551d19038591ccca37b069ed1e648ca760ea15e696b1da5f4a39f9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/195.mp3",
      "sha256": "6faab4676c942ac69f9593116314590b0ab61d31ec328ad9134dd8458de66876"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/196.mp3",
      "sha256": "3b1b8f82576ff3c0fe3d8ba55545d88e89b52f33daabc93a95bee07813650cc7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/197.mp3",
      "sha256": "cf0ab87535bacc6ea6ff9d5ba3c61c8b663a9bddc1f2b4b3e0c51120cb001fbd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/198.mp3",
      "sha256": "217bc4bfd97d6f8cb819cbd8fba56c0b3c8949fe8b4513f0b41b95038d9a7894"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/199.mp3",
      "sha256": "05463591dac22d6813d25450da674b7e7fb9b148b16cd1f0cb13803253da0584"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/20.mp3",
      "sha256": "dd3ed0c4f08d6500db96dd801069e84678404b007207a1660fa45c4d0fe3355b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/200.mp3",
      "sha256": "7ae0369a4e209282de2bc92206d031fd527469a0ff5a96bc7bc67dea31910c92"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/201.mp3",
      "sha256": "efe0fb967e3e9257ce57e403809142c82d946363c786ef7bd2c7d2a2a60e8778"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/202.mp3",
      "sha256": "193ad952b5a82314f9ceb77973025d555549c2bb840ad532a6de1f05e1e8755f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/203.mp3",
      "sha256": "a5627a84a831e8ce8fc720f5aa7a1a4b0a07ea56ce746c2163cbaf436964ddf5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/204.mp3",
      "sha256": "c87fd1d273508db6406fb6622a0ca5166bf2c4c855aea1d11f9bf3eeaf01d972"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/205.mp3",
      "sha256": "361a1e3eb60e3faa0247d8faa7b1f046520e96454af46d8a90786d863c1142c5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/206.mp3",
      "sha256": "9431b15ed64f1eacace11d21231a8f087453171ac67e79f5c4b49034158e30dc"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/207.mp3",
      "sha256": "ae197d0e64aad1039ced23861abcfc74c507be555c13033e74518bad595b0eb7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/208.mp3",
      "sha256": "08a377010ae515602e27c9f2d832a202452c41366d9d0caa1c082645c79132c8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/209.mp3",
      "sha256": "399a85ad8d6cd88a7486dc4f0aee1090db125c280bdc5d6f55a793464d910067"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/21.mp3",
      "sha256": "95ee2f7b66b1221df3c56f5c2bfb00ad989e16227eda25e900a7487ce3263141"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/210.mp3",
      "sha256": "432afdb35e187673a69ee0f83f4b4035631a99ffad2152343a90fd335370fed0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/211.mp3",
      "sha256": "583907e168a55437a776eda7414cf0b1858897f51967bf2edf2925c29d2f5732"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/212.mp3",
      "sha256": "62a11cc759b4026c45834538c3b942dbbaffe3a9999db2867039c7a32f18f5cb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/213.mp3",
      "sha256": "b3ff142cc452926b5c211d512aaf0e3544b555aba0d1be965148996835693c0a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/214.mp3",
      "sha256": "d8105aeedb376b1c7e85e7e197526a6793447e6c9729ab278859112afcc51b41"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/215.mp3",
      "sha256": "ea1121dd1f946a0af4d4728f803f0bc94bc83b7052b25a8cc5bf6625fb39f87f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/216.mp3",
      "sha256": "a46e50cf1eb98fdd021672b17acfaff55a4b4cab9c68ffe105f0e8c4f33974db"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/217.mp3",
      "sha256": "ec4c96bfcd961006064cd363f5ecbb9545292aac424b69b07c0ca82a045f80ee"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/218.mp3",
      "sha256": "4b86f6746476732a71085eba4da8e3c7464d5ea80c11ff375e551cdeda0ff839"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/219.mp3",
      "sha256": "a023f5065bc33c66a22a77ad76609f6e7d0c2aacf53b625dce4e003447135627"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/22.mp3",
      "sha256": "a24eca2453737631d9277238bd2e1b4475db6fd383774c23cbfd21d5fe66c968"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/220.mp3",
      "sha256": "10c1fd182532f2dce9d6c014d2642258f5c9acc7b689b1f19916c2e8bba031b7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/221.mp3",
      "sha256": "b9da8d9c3e3e8d1639921ef46cf91d11b6f5d565569054226924e3112645a499"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/222.mp3",
      "sha256": "1cd4b3a883da39a93c9b2d73c2cae37c9a7c97c3bdb7afc09665dc2a233deb4d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/223.mp3",
      "sha256": "2d8dcf6b9cbb379dcf91fde3d22110b12ac466f6d6f8335692040f53a6a7dbf8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/224.mp3",
      "sha256": "e19210bd3f1fc6c52c6f3089a8c217b7f6c63776995adddf9e59eec1a8f51f07"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/225.mp3",
      "sha256": "06a01220236d758535f3dbe644e595e6e65c609d26c2abd5a807e0e867e8e68d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/226.mp3",
      "sha256": "c396118c88af3f0400edfd32c6ff0eb170c94cfe6a281052c60cc7d2fe57014a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/227.mp3",
      "sha256": "694307addd080d6ab79efefc9084c1f5671efb96588204a73e713c278e729c19"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/228.mp3",
      "sha256": "81bb83d12091d5d743ae9dca05af2e43a0400754938931e703ec2a50480fbe9f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/229.mp3",
      "sha256": "ca4ac249a1ab858f878c9303253b4414a4470a101a37963b75f8ca0ea76b9641"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/23.mp3",
      "sha256": "7f000598c53908d24e968f7dc582c221fbf240ef3292e3a27f9528c8129d13ce"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/230.mp3",
      "sha256": "970bebbe0f4502703654c0df8e6b95056828e695ef3074cdcae0a66e652ff04b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/231.mp3",
      "sha256": "7dd434e74a6bc5d2a5417b596217d442823b582fead3c4b3b2809e64f84e8c3b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/232.mp3",
      "sha256": "fdff489d5808acc1c93f5bfc01afc8a72966c61fc9481baf429665a9c540d9d5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/233.mp3",
      "sha256": "9da42c06cf76279b7fc54501f4b2bbc68deab1bc3ad025b728bac8914bda7107"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/234.mp3",
      "sha256": "964711ebabea4717a944ea39f0b45c3c1615693cc35622efc20b91636106807a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/235.mp3",
      "sha256": "b785798045c9ad49e6a46b90e90eeab1fcb12c7ef91e2ead30c740a58ba3b7f4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/236.mp3",
      "sha256": "f092834bd6bd32a34c5fe9c7e392c646909f0f8e61392ec4b198f147a0e49387"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/237.mp3",
      "sha256": "0568ac25033f27909879e453b170f6eef5577f999a16c6c4568c501515edb49a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/238.mp3",
      "sha256": "8a47a177e813a2c033f6355f58baf7bbd3bf9da7e052a503532d769c6102d7f1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/239.mp3",
      "sha256": "cf6b531b5c1365b20fc6b5ea06030fea126a592dc171a0b3785ab298f9ff74e7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/24.mp3",
      "sha256": "6a45c8129084d32a3250303087adaa64da2a9225580771c7344e060baf8d20f1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/240.mp3",
      "sha256": "dcdae56284315935ece908cfbc6aa3caeaa4fc61abe785516ea5ca11e5770ada"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/241.mp3",
      "sha256": "7536b10d4a96170aa311b21e0b6e98639c43391d72c2c296d37033c05bfce570"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/242.mp3",
      "sha256": "062edee0467b6ff444b5094f7b36faba847ce604795f1e5580461c562bec33c1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/243.mp3",
      "sha256": "528a7060e8a1c2b73d45ea9e12db0b1b204d2e16c9a490449b9972e8f1e24585"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/244.mp3",
      "sha256": "1945e9530406f975a6913e9d7945ce0aed2d02f18508c0d7608e92f838a6be9a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/245.mp3",
      "sha256": "f67eff01a50690832a4a9431960f4e80292de492fd0a31e46948b4a50e60e96a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/246.mp3",
      "sha256": "b712e714241b9a48ceee8805539fb1acccf5be55279bdeb244728c7f95c64797"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/247.mp3",
      "sha256": "40e21a6f82426bf5c4be121ef816572a5900001ece22dba24b95d53371f536f1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/248.mp3",
      "sha256": "dd75c8a6b1c275e76709b06402f19b7e70dbcdec23f9dbc405184de0c4594e20"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/249.mp3",
      "sha256": "d2ad27a58a4d8e3dfd705398970b2f654a9f188473b3ff022d39e9ae87ca1f22"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/25.mp3",
      "sha256": "857bc6d412c99255bc2e955c09fca3a366dee7098e1f0d388b2ec887ce739fb5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/250.mp3",
      "sha256": "59084a1f31b829c2456fcd83bedbc95b5c47811201956458538de5aa3cfdc61e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/251.mp3",
      "sha256": "694e81d94d54be91f4d8764e57cca4dd9274354beb02fd32a8cfdd6058c8b370"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/252.mp3",
      "sha256": "0acc4db3951bb1dbb72706c9c95518628bebd9f4ea7e9a3796f8dab32165fdcf"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/253.mp3",
      "sha256": "97a1174c8c17a30d4f06cb903355f85e989d88ef1cd744583b757dc1f1557380"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/254.mp3",
      "sha256": "d6a784794223e69ce01a19d84bed904117053aa843e5afdb2f0d9574c4b75da8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/255.mp3",
      "sha256": "24c50c38db86e4c17bfaa6f52c30981029820ceae138fa8a01f55e4b2851f84f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/256.mp3",
      "sha256": "6c56d532b87ef4502319f964176921ce612fcb828a399d8943056cc47d9780a4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/257.mp3",
      "sha256": "ba930e6bf4a975cfbd5f475d427d708bbada663264ac973388d23b37f47aa874"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/258.mp3",
      "sha256": "09ce0400e86f92cebd87c12ede40adca5bf73bbc3c610ca57fbed6c5e47f6856"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/259.mp3",
      "sha256": "40c33ffaa5e187e10c66710ddf9d64e23671630f322463160a5ba0cdb927adb4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/26.mp3",
      "sha256": "94b22823e4935ea891c38aee4a363ca899ddb0e1568391c96610371cca8ad0e6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/260.mp3",
      "sha256": "77078721660f41c5e523a9e3ba1519bd32e7406538f803b8e94d2fb9e83a7d40"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/261.mp3",
      "sha256": "83d48214af49707dc675b13de2075cb2dbd5ff010fdf20378696d4d6904969f5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/262.mp3",
      "sha256": "8038ac9a07f5c62bb48a4150dab9d65dcbe9b04f86af130f6d91bbc42ff720a6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/263.mp3",
      "sha256": "09e4f6a7a141dcae5a7f8cf30a98d0eb5df225a305c6b80e88a5a99ffc62d63c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/264.mp3",
      "sha256": "d6ad0d31b66bf1b7349e7db6d3a298d6d076507de809f5bbe9112b71f35dd598"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/265.mp3",
      "sha256": "3e9cf8c8713cd4fc8c50100e7156dad7cb72ead01f83e19b389806b9d8f8eca1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/266.mp3",
      "sha256": "20968a56aa2c2debdb9825a13df6f71700c24463ef31ad237b3a218f939ac047"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/267.mp3",
      "sha256": "ad276467c158364d8784322662b820cfc51ced0b5fd86c416ec437458ba8139a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/268.mp3",
      "sha256": "8dbe888e3a02f4f250188093603ac24e64863c59fbb68211d788433adf168011"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/269.mp3",
      "sha256": "ad1dee63ee29c740d500ce6a1d0c18dc536f97c09df75c6e423b48868aa57257"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/27.mp3",
      "sha256": "6d6f602b387da513f3c4b14b632589eaecf44bcc4c16cd1ce8c678b34b0bb632"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/270.mp3",
      "sha256": "297b90c398a3346757a6e4ac2171f1a8a5d4a4adf349445c8473e7c52e112fac"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/271.mp3",
      "sha256": "d23d25562eccd9d3304dfbb6924ed1c53eac89eebdc80b3e021919b200917408"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/272.mp3",
      "sha256": "6b18c9ba9808fa2993070a0426ae7c4a92edfccf2e5eff453a173e4725d034ec"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/273.mp3",
      "sha256": "160613bc1116ad126a609191620371b02781146b230fe1a0e4b23524b643c1ba"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/274.mp3",
      "sha256": "5c444e0ff13cd0c4c2bdd820cfe6489df51a3cba2624b69bce9839093f047273"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/275.mp3",
      "sha256": "ffc4d5121a28fec14f2af7e28469f8dafe268372c6c1a43108bf795e79316cba"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/276.mp3",
      "sha256": "584dc959f5f1578330acb4b56e344c68c26bb0b9cad59e8b2565b8143f33fad0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/277.mp3",
      "sha256": "3f8f990b281aba96f9c91d6b2bdfe17fac3348a1ae2df136a8173614054fc33e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/278.mp3",
      "sha256": "a9db7e6208a33d62dd5a96d5ed6d671dfe5da648684a821988cfdb062c2a5bb8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/279.mp3",
      "sha256": "ed86fd6ba2cf563a50f6161940bc556bf795bde6f3b5ed673144b5818967944f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/28.mp3",
      "sha256": "0af372a5d891aa696748fd4263b6ab5acda0cbe6d33139c08197322d31765f32"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/280.mp3",
      "sha256": "b851e1f1139f201ca407bc5cef65b4ef973ca12f733da8224bb71ec6bd38329c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/281.mp3",
      "sha256": "58f526d82f674d28b3b483e39700a9acf647437ee17446d320434eee09ec15d0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/282.mp3",
      "sha256": "20db7b05f5171cd09d2549be291f51ef89844d8b0b9e88ed9e6c98081db9971a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/283.mp3",
      "sha256": "afb755147cf5dfb88ab72270212d304bd81cb3638f18509b3f26519b1b77a7d8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/284.mp3",
      "sha256": "3d6c488914f4e2eb730c2ec502766f31447ea2d23f1ddc9b28119e76aefdf162"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/285.mp3",
      "sha256": "0a921eb18e5ce39beab63f9e0f93a9d1eca69f66a4feb8ed8b45bffe3c2a3d1f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/286.mp3",
      "sha256": "e1910fb0ed31f885047628f174161ac7119f1f8123c3328d3b35b54737354729"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/287.mp3",
      "sha256": "26ecd6686d13330f5ec2c04ed373299f271c330f033e7ea2da698f8e651e8394"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/288.mp3",
      "sha256": "7a8575cf861aaccf287f6ce6697802e0e55f11e274335b64c370308641e0fcdb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/289.mp3",
      "sha256": "92d08f533f51b1ea94933de64aaad4a8f6effe2bee401a18f48e9016660fee44"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/29.mp3",
      "sha256": "a0b605eaaac4df96b1e90f418c50069338d02b02864747986c444759ea0d65da"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/290.mp3",
      "sha256": "15a8789e51f6f9d49b92719aa6e6936de966d44c8b1697c994b9bfc303072334"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/291.mp3",
      "sha256": "9a24d247198bffadcae7386e1a213fde818b6c8b794da74ade1ee72509356250"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/292.mp3",
      "sha256": "ea652987ca7af72097ecfab06fefd647979d5e9ff1aee3cf808b128bd8fe676a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/293.mp3",
      "sha256": "10a0b1a8bde69482aab4cfa46d604e403c6fd4d18eb1421ccdc7b86147f596e4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/294.mp3",
      "sha256": "ed576b32a4ecb2a6c743e1022c0efee5eab3c1d78f3583790385c58cb60b6ad6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/295.mp3",
      "sha256": "cc06e546720baa6ee428049b445cad1d5faee86f6723e65c6fa69f250df36d90"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/296.mp3",
      "sha256": "d8395682955a37853c81f4419616915c7c1c7560ab970f6951a5c92ed96880bd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/297.mp3",
      "sha256": "845aa461f9248fc699adfcb839cf45eeb69d4269483fcc4ea4b09de30e7689e7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/298.mp3",
      "sha256": "6f61a9d780ce4049a4241fe5ae6b59b2d21a629a258adbd5dc85e29ef4fa05f2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/299.mp3",
      "sha256": "1950e52eeea506ad6cbba17ad070db95237092490d6bf23feebf95c867ad92f4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/30.mp3",
      "sha256": "ccd5b5ee0d28dab5e679e03ae9aeb76276efc5fc3db7df28f5fc7b88094d9be3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/300.mp3",
      "sha256": "c9073cff9baa9f32ab8ba036fa531d9dfaf4be0ba0bf0c3ad60c47043bb8792c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/301.mp3",
      "sha256": "bcc6adcf3a801bb98abb91df868947e0ccec2fb58ff305e4fdd134c03c12033a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/302.mp3",
      "sha256": "4c3eca4cba5008af8f5dcdddbbf7a22f81442838a5eb5234a8c5bfe719f15c80"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/303.mp3",
      "sha256": "0874c7366a1de92750d4cb949f5f19fb5f9db92da389deb74746687e170e900f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/304.mp3",
      "sha256": "5d4ceacf31f4a8bac7e25a9a8a1a88c1fee85e69b6c42d6d30ca3d3420266338"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/305.mp3",
      "sha256": "514604827b379c8a3254d724ceb03360e3a32b5db9d9976aa8e62bff375b393e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/306.mp3",
      "sha256": "4aa696ca9038246512f64e20acfe46b9a40fcc0da5bd74bea4f2042c513725ac"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/307.mp3",
      "sha256": "9089440769310e9bfac35fccc5b9e5157f74db6711a76b27510e4675165f27c6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/308.mp3",
      "sha256": "779747c8b8ee428ad1a69cc61f2c7867f3215c125efb56d755e995091700533a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/309.mp3",
      "sha256": "392facbf1517d6265db6525251e0f575253aa73dc942952550c7b689620b15e7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/31.mp3",
      "sha256": "1f099d13433e9cae7e14c25041ba764e66fcf9370789da6f9cf4d7211f1e5780"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/310.mp3",
      "sha256": "c5e7aa1d7de59bc34e696a3e8b6436314c3bfee4ed244b69c80fa4a6125c6934"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/311.mp3",
      "sha256": "c81f21935b90de0bbf5ebfd88ccdea9c7f2b73dfc945eb487803dbd86b999979"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/312.mp3",
      "sha256": "c7256ed453167fed3d28ae5bb24aefa0df63b155f4e6ab2dac89bd9e41738d8e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/313.mp3",
      "sha256": "3c31b87b2ddf1ed20875ac4557dd2bcca3cb6e5d9f526b0f941c9a4570b59eca"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/314.mp3",
      "sha256": "7c2ac61fe1fb0dfa2dd134ff67bc44a4925bbc3263f00a566e26c42571f49027"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/315.mp3",
      "sha256": "c29fad9f588fd55b58602d66d187cb0a698999927948b4a4d66f1c9474f10132"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/316.mp3",
      "sha256": "778dd00fa76e8bd47353aa8306acad310ffd2469c7a2a0d7362caf1728d191ca"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/317.mp3",
      "sha256": "62fff5604e4690302d1cca2645f01e5f0e8a4b53fcb8cc26fce818b4dbdf17c5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/318.mp3",
      "sha256": "89c36eec05480fde66b76accb5ac1cd43f1043f2e6bdb78d0f7d17fe056cd255"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/319.mp3",
      "sha256": "0d63aa09da7f545c22810d2d37b5689c329ede2a67934d1c7d115cd83a8278eb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/32.mp3",
      "sha256": "158a0258b8b9ec5d7759398af6ec62c1cda458b640614b79093f669bfd4c74c9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/320.mp3",
      "sha256": "83439c3b932d109a9132cd3a218a941de5899e9ddf787923e45d1ba9bc1482d4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/321.mp3",
      "sha256": "5cf9061a906f53eb01f65261c4478c276eb80c8be2a7e1223fd809805b52acdd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/322.mp3",
      "sha256": "ca963d591e0531080495c6f3b1afad8cf48397184101daaddd657a30dba332eb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/323.mp3",
      "sha256": "d814b0fa5d49fea39e50bae702c00b1454c875dba2cf36d37b72d08a0bd0d146"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/324.mp3",
      "sha256": "50e64f2764b41f7065090fc0689c0c3e50f62efd425cfa88a84c7e9fd6e5e744"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/325.mp3",
      "sha256": "48039e49e1cfd712bc7d1cac382c8608afc5cfb46396dedf77c073c42c928eea"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/326.mp3",
      "sha256": "5f3db2d9bf15305f251ee559676ec5b87fb992b8498503de63742603b5561389"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/327.mp3",
      "sha256": "15b1680aecf7476fac0fe334589ff9ad1d9f52647f1af7af630dd03f8cabda20"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/328.mp3",
      "sha256": "1e8352ca235410e17db6b59a13d845fe3f91972d8c5976ea0ca29edd0a67d4b1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/329.mp3",
      "sha256": "36453addaba612318dd61b70fcd43b45b6168792738ff1611a4f38e4664df1c1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/33.mp3",
      "sha256": "6ac88d1a90563f1733c2ab48135458026001ecb56d2c1c2e7a631889437b00ae"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/330.mp3",
      "sha256": "f59dfd0bdd77b46d6ff1532f629bce43c907b00a3f6c045da2d18cf808b611a6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/331.mp3",
      "sha256": "2728e8d728aa69bb65a7451bd13c96f3ab17290defc1ba26089b4140a6043e73"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/332.mp3",
      "sha256": "90b6afba1e3bd82ffeee30b0f3bfe9468bc35589b7b10e9e1099826b6184d7d7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/333.mp3",
      "sha256": "ff72dd773348e280a7e957bfe99223ebf89b3a01d0803c62592e397328ee6169"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/334.mp3",
      "sha256": "262a5c3aec0cf8188b5c0c92e9c6a22232979292dc36438e27c994aa35b1adee"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/335.mp3",
      "sha256": "57b6679c7cfc6e84d9e48df9657bd79abf9aabfae7dae266661ff3c133361962"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/336.mp3",
      "sha256": "157bb15b28fdc48fa398ae07485aff937c7ff96238e04f56dfcc35cd1e0130fd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/337.mp3",
      "sha256": "d53587cbf2e56e07e1c45885d60410f87c8d2b894ab51c2c8e17d57c02fe9bb4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/338.mp3",
      "sha256": "0d1ef6784ced56ed3acd5606894932556399c323ef48ea091bafa099b03bfd71"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/339.mp3",
      "sha256": "332865b1fd75b59f5a0bd2457ba9dea2899e4f072be19b6108b45840ae48ec0d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/34.mp3",
      "sha256": "145be67cdaa94272aa53cbbdde83474b1a8c6b660adb98f7977cc87c38f5a4c3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/340.mp3",
      "sha256": "0f90d8db4a8d8394044447f429234242c82195c4bbb797b535e42bf874d8131f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/341.mp3",
      "sha256": "2d341901bc7b42ad57a3da048dfc7ed7aefa077152236de7248b8d223913be1e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/342.mp3",
      "sha256": "0a5a138717af06a47659a48fdcf300655f5c23c99f67006780a65edd6dacca91"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/343.mp3",
      "sha256": "54fba9c057ab9f89649129d66fde0aa015d76770ce5e5686c1cbe96c49408c55"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/344.mp3",
      "sha256": "f3342c5706537f1c91fb727c62b166fd62eb34b4107ea393c3307abd12006366"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/345.mp3",
      "sha256": "8898cee351fd969498bbc3cc8679a1c2d3d9bab36e123ead8b5af431dec231cb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/346.mp3",
      "sha256": "97bf28df5273da27cd2ae2c99a0231f8fa355ee55116905c55e29d1d4cfc4483"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/347.mp3",
      "sha256": "3835e371572de7b89b1e3eb1b79664a1b4b9d5727f9be3958ad3306a7ca34dcb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/348.mp3",
      "sha256": "7206382552b0f379200a6d93a44670793d86f3f3d3f877d22bf1095705ec87ae"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/349.mp3",
      "sha256": "6444154acb7604e7a3a80ad45cce6730536840e28d65b077859c30b7ca1812e4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/35.mp3",
      "sha256": "4e97b54fde45477da08cbbfd355a11660aa16b6fb1ceb1c98d1c7113eda34f55"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/350.mp3",
      "sha256": "066d950a2d023a1759fb379f70106c144efd2d549abe987bafea9a735844bcc3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/351.mp3",
      "sha256": "9aba8bb6f14aa240bbb8c74b240fed853941c0d21e912d410b38f222647f4651"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/352.mp3",
      "sha256": "4fcba6d6fbfe92da06b1c15f8c1236713dc6f8fff275409573f6b9d129aec40f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/353.mp3",
      "sha256": "9d84ec4339422c7e7fa95fd0e6957b75b1a44bd3de961445e90be0b9ca509672"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/354.mp3",
      "sha256": "29c69e1661008240ad1a9fbe040fbcc8bdb34771762b46277ea976a99eca3d88"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/355.mp3",
      "sha256": "0eca2d062e9d7a30a78de23b055bae0fd932492f57d66ee68ba60d81a117fe3c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/356.mp3",
      "sha256": "4f906a23c3e6f09e8725b02373c765c02916e0874ab9d00b4987f27a0a2bf3e2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/357.mp3",
      "sha256": "d0efbe5c0d15aae91b919c196a7c5834ff0bdb827b976be81ad9d0ada83c97d6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/358.mp3",
      "sha256": "7804b7e436480fb2261d8cc1707429ad515164bb4dc4f5ed8cb95d468952ba62"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/359.mp3",
      "sha256": "20b2ba85d5117030567cf957114db203310645a60a9643d0816e9d59924e35ac"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/36.mp3",
      "sha256": "3fbc2b8f16512697cbaea9c200f3ca5c49282861532e9c745ad0d72ec7120571"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/360.mp3",
      "sha256": "ec7661283ba5d0840f2b7b9d263f688abeeb73d53d9599d5f766421f4459391b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/361.mp3",
      "sha256": "e92fbf8ca82c12c5e04c425942ffa45e13affbc06a335e53e3e85ac4c45dc8b5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/362.mp3",
      "sha256": "c9b8cf54544517da37668f3d88c95fc4e2975e19877005402e385971ea6cb84f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/363.mp3",
      "sha256": "e6efb173f13f04561fb37a4d1af1d825cf20d88b9eef2b645e550771cd2ade9f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/364.mp3",
      "sha256": "0986b0ee486c7da47bfba4a7b09e0bac988ae7835fd856072338f7c34395b722"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/365.mp3",
      "sha256": "03111df3285dfe2eedba4fc57364b25fdc521a0c6dcdf44858bfdcafba88ba52"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/366.mp3",
      "sha256": "a717c21794a97c4e5f5f50339b15219026f25be89d555b35d3c615c285bc2499"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/367.mp3",
      "sha256": "ac1cfe5ea215d7255d49d9e5566368e2352eb19f69ef571c4b97cbb2525f264a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/368.mp3",
      "sha256": "364717f2756ea7648e7182cfb303190a398fbd247a142912e5790e3d73c499c3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/369.mp3",
      "sha256": "14f77846778196276eb41d054488347f25103092e6841f592bbee9a15ff54b51"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/37.mp3",
      "sha256": "54c613a256cb82eee623cecc6245571096bb67e5d3b07d7fe77b5fbfdae8bf68"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/370.mp3",
      "sha256": "49ed9598743fece53da69abb60bb7630cdc527978c25dab8b767a8a34f15f308"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/371.mp3",
      "sha256": "5ab208fcd8a7d6c3eab466ceee996569c6a13cb7cb383f24f74dac74f354d198"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/372.mp3",
      "sha256": "b24418b4337bf81b7a560ba43d85376608301ddbfa4e8923ad2ef7e811d715b9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/373.mp3",
      "sha256": "773d39ce54b6b91c92af44222fbd60bafaaa475852cab64c6647e55ae9f6e32c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/374.mp3",
      "sha256": "41d155511c6bf588b61d6bb31dc580838613ad8f009ddc8d04e9a4259cc55b0a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/375.mp3",
      "sha256": "d7d77872d6ae7919f68f8316bc62538e361e9e08799b58d8cc47cb64a8ef56d3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/376.mp3",
      "sha256": "b4e2a9bd1ab63d25bf0680da8811ac9abcf1a29cff5fa8177a69107e85534115"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/377.mp3",
      "sha256": "1fec4f014b938762bd101ea1a9676dc243ec19f60c8b1d395c750235116996ee"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/378.mp3",
      "sha256": "97bf28df5273da27cd2ae2c99a0231f8fa355ee55116905c55e29d1d4cfc4483"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/379.mp3",
      "sha256": "14493b58781357ba817724d51f1ca550426ae5df50e959255f0cb19a8e1abe84"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/38.mp3",
      "sha256": "dac2aedfcb1539507dcf55322ee783f21a9f469bf6fc8d365757219cf23e80c2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/380.mp3",
      "sha256": "96f7629c87f5ceeb8adea6ca1d5552ce0d34830b92321d2cd3f0a53b7a55dc56"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/381.mp3",
      "sha256": "f08b8ca621809249fad87880c49f0929dc1dcba6027e066aea2b3221fceac354"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/382.mp3",
      "sha256": "8c311c1a115a1c094a34330a4d10418336047be67478dc1dc3e99aded02a523f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/383.mp3",
      "sha256": "cfadc068e7ac871b4a72ef51a77c119818454a9eb87e26b77f5dbc8459832686"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/384.mp3",
      "sha256": "34e6340a2628fa98eb030e8ca76a75212e24b3531ff3248e175cd7bb9158905c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/385.mp3",
      "sha256": "19b352e3ac6a355cb39a5b68ecbfb0fa363c9e5ebc32edc838da6b7c0d046f29"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/386.mp3",
      "sha256": "73e8c17edf7b2d29a03b90987927b6efefc1490cda7570a2c1de81e814214618"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/387.mp3",
      "sha256": "04bded93cba4acb75ec2d3f07c61c280f4c93246143a4a1025cb215a08377148"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/388.mp3",
      "sha256": "816a0bf5f8eb4634360347e9e7683abf044e2498b75c16ecf7c777e755259338"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/389.mp3",
      "sha256": "637fdc4e9acac1794f30b75ac54b021d42d4d0dbdc955262275eefe8ea83b3bf"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/39.mp3",
      "sha256": "158b3c28f552a46cc817ae99e98e09e6b4ba8e774be91a452d0ad5e23315e6b0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/390.mp3",
      "sha256": "1339774fab3e2c05715e7802e18abb594368e09a3ec575b6400b7fa078df3c58"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/391.mp3",
      "sha256": "466cf9f8ddbbcf02cb3d991dfbe0d971071f93290652ae8c5f2ec0e1d33b2be4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/392.mp3",
      "sha256": "b15f5b2a18be3828c8e084dd43c441a26dcf88cde7a809c37ea0969a89003317"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/393.mp3",
      "sha256": "097e1f10d0ae80f2c52612e244c3912867cd4f8e5b3e053da5f832302ee13104"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/394.mp3",
      "sha256": "02ee1db8e1eebbfdfe188a885dd570ee6d9b8f0e3b091c0d4189105bf8aed8a0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/395.mp3",
      "sha256": "a3ec19a329914ed0e56f59d5d0b6d03f56d00244d0761214e572ea06b8a1d9dd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/396.mp3",
      "sha256": "c17c1e168fcac5ce42d9ff5f3deca46f74e6b90be435ef6ab6faa29e1cd41a60"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/397.mp3",
      "sha256": "3e9ac5f9e8fddf38ce11dc9872e1bb2c5966a0c4a402d101cee76a07cdd4bda9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/398.mp3",
      "sha256": "18ba5345a7d06e6fb2a5eb1e88e7848f60325e3a6fde963eee677d706deac6e0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/399.mp3",
      "sha256": "69d33f53cb6017f0a9d463eb4a95f1e417be9fe29ad5f3478e783056cd8942fa"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/40.mp3",
      "sha256": "11fa1949c26c06f211f94d98cf4a3c312a8219bce22a95a32bb661d6ce94ffc0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/400.mp3",
      "sha256": "9666226dd8f0d73342577277f28542565961ed6280e652ef16b87b5fe5f7e7b1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/401.mp3",
      "sha256": "40df5199d703f76381d3fcb3dfb163aae87dacbe38436e5a99cbd535ddb4d7be"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/402.mp3",
      "sha256": "b0fc4f4a3d1c77075f02ffa7581ce29c70809fc8561552f92ea2ebfcfdc3d4f0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/403.mp3",
      "sha256": "ded6dc2219973b24bd9338693afbd5a4909c7b73e38d4e66d949acaede7ae323"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/404.mp3",
      "sha256": "eb3f7bcfe280c511ba8ece3c7000c002e344e4fe4388ab4461a22fb5c16a9cf2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/405.mp3",
      "sha256": "d2cabee5dcdf64a36807a3727b843bb7c3b07c45830e30758a715e1455cb0e8e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/406.mp3",
      "sha256": "7a2ae58c5c3bb85fb7f2289ef4841c54ec7339145fa3abc68db1bcf714e3a773"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/407.mp3",
      "sha256": "7da08e2b61cc69ff232803e4d95e9bc8343720e4cbad261df888929c6fbe6c73"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/408.mp3",
      "sha256": "47e7bb1638f3f45f9199b510a671b2c623f40e531753e59db7f81dcaa427dd43"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/409.mp3",
      "sha256": "429b978db6f68c6732431dd9c1526774ed76595b3488dae3f079988d8aace787"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/41.mp3",
      "sha256": "61c61f8f5d41ea6057bffbac3b07fba4be3b73bc282100536e3eed369636879c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/410.mp3",
      "sha256": "b3c2abd0287d8d6d17cbe8bbb7a1e89361b960f7223b4bf9a9ea5a5ac343f29d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/411.mp3",
      "sha256": "00e638d0d491010f0830f97770cbbac328354085f7aacabd4032ef046bb0bf40"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/412.mp3",
      "sha256": "412a382b6a2679e5139e8d184f5627fff7fecd1e2801b1cb68ec9ab9eb1c0662"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/413.mp3",
      "sha256": "ee7a7156dd84c83c9b3b85a3a14a54721f97a0b2696e71f63687589c2bd39d8d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/414.mp3",
      "sha256": "ce46fddcdee1301cd3555d5b9cc705690655548e4156f46c5bc464d8d3b7f8c9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/415.mp3",
      "sha256": "8d4eddbc3d1fdfe25a7024d99388e8afc17c6f57d5cdbb8c65f9958f85d83ac8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/416.mp3",
      "sha256": "6d46ad1cd98b53cb5d65a0bdaea26fa6e3ee2d74889d384b281c682005dd7d87"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/417.mp3",
      "sha256": "7624a947d2505a9dd3945ad29359cdbf4f336e1fc4542649bf8c7fdf606501fd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/418.mp3",
      "sha256": "58370dd3b8c90c68830064bb3e31de988ca47ccb294d8da6a61c840c6bbef859"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/419.mp3",
      "sha256": "91112440b5520bf3379129bad9181de661fc3286e9b7a77c03fc296021a92996"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/42.mp3",
      "sha256": "fa8fcb98af12c4c82252268dc2291ab2467a8fab2a03a2f9930a11cbb80ffd24"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/420.mp3",
      "sha256": "d814b0fa5d49fea39e50bae702c00b1454c875dba2cf36d37b72d08a0bd0d146"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/421.mp3",
      "sha256": "1e8352ca235410e17db6b59a13d845fe3f91972d8c5976ea0ca29edd0a67d4b1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/422.mp3",
      "sha256": "45269f8e40f1dec885f5faf1d7f26de0ff191f43aa540b7406515e6598d9d0e6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/423.mp3",
      "sha256": "69588bbfb1079e6645b0d0fa5bfa7d7c6876faa17f7dc6db7ec19f64372d4235"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/424.mp3",
      "sha256": "dd24fee1ae254801cef4c16c908e6b4ebbcdbd904ce56adb7a6c6c62544779ab"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/425.mp3",
      "sha256": "bee14d6bab2cec0ac72512c21b9657a2c8ee1238de9a6a61f67337a7f0ff22ac"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/426.mp3",
      "sha256": "9e20a6639997d1ec5d149c83bbf9f99619a4689caa63e2df4ca6c18d8098979b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/427.mp3",
      "sha256": "74bd8122f5c25c0bfc05f44bc6ba5a662a164f11a8efd883aad6e384348e3373"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/428.mp3",
      "sha256": "d57cc08b5509aaabe955c6cfb90674f78635780bd77adcf037397888936ce91d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/429.mp3",
      "sha256": "d3b85bbcc756435106c7ae3a59970e0bfb88cbc6cf19deb577f0512408a11019"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/43.mp3",
      "sha256": "367d3d47ab4a10d7fbc76cfbb28f947644250e560913c09d96eb260427e9f8dd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/430.mp3",
      "sha256": "626075b1db968401667393cea9634a6749a0d8c4b28ef258b9bdc0466919d1fa"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/431.mp3",
      "sha256": "70f9931abff48de22c900a3f230e478d8445f4ff8853c5442aa1a6817a0de8ef"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/432.mp3",
      "sha256": "13513564c279da4728a8445b310094aec490dbac1788b2de92056115939d30c0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/433.mp3",
      "sha256": "06937ee777ddf61d534f52684f640cfaaecf46acce403df369731bdeaeb36bc7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/434.mp3",
      "sha256": "ae7206fe0eb1eaceb713c1c6452f5c4de72e5bdf0b221882746adb98070757c9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/435.mp3",
      "sha256": "12aa9ffe9813b3242ad3725a3041f1f305558f85bdf75ce5f39b09511eeb8ac6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/436.mp3",
      "sha256": "8ef90e4eddb2c779f2ffbee858a40de20a64715cdd140cc201ad199e3ac39ecb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/437.mp3",
      "sha256": "ac88beb2a893bafa4ccf95af4e188851c9b40d1d6e606a6eb051610266ba5239"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/438.mp3",
      "sha256": "11138735b0fb25603a8a86c5179a5f8d362b2ae46ee6636342ff79e6bb3a554f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/439.mp3",
      "sha256": "593551a3974734453495dc471f0f12c83e2422338e46959f61e200aa6a14e127"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/44.mp3",
      "sha256": "ebcc5ed85fdd072977fe0180e52483beaf6d724eb40ef232378b152d7791a76b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/440.mp3",
      "sha256": "eaba3e9264833b2f3525dcadd2e9a752716ea990584cdce69b20339415f4e3b2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/441.mp3",
      "sha256": "62cf8349156f3ded29871d7ebe68bc1dfc692646d132a7a1812cc1dc2dcd7e09"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/442.mp3",
      "sha256": "c1a8b2fc099bd46f00b45e9f11a4795153d5d4f44151f3df8d20ba404a8ba5fc"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/443.mp3",
      "sha256": "00f1b03302070d53928eadd84662c90b2ad1689b8c8240f26e7d4977388dc74b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/444.mp3",
      "sha256": "e0aac09f173cbb1bff831bcdbc4faf5304241b7d7170b6f9f3029e0c3669d3e1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/445.mp3",
      "sha256": "74e54ce761f49b83cf1aa8bdeebaa6fdaba6abd5348d7f6bbe41951cc8f2b5eb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/446.mp3",
      "sha256": "b6b95e8455a2897baf640b154c75d36f7bb9ba02e1d9d27bcf3e083833f12314"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/447.mp3",
      "sha256": "2bed1275ab95138d434fa6f02f83ce87c2b5076d30b06d84a0bda3a468ed04a9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/448.mp3",
      "sha256": "05041e7b8ccc4d64b04834d0557d1bd6e64a7ce17226d3601ad2c90331971e17"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/449.mp3",
      "sha256": "e850c3d35e5584b6a57bd2fa9c85ade6bb5717a4ca964f98d45a436ea000fd71"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/45.mp3",
      "sha256": "92df43ca45c8fd93929deda12feb0e73b695c1ab8a04c2c5fa92076b8150a93f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/450.mp3",
      "sha256": "db5c2020f1e53f116eb61a7d0b26b62c212c80c063bc683942f60244a83bd16f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/451.mp3",
      "sha256": "36453addaba612318dd61b70fcd43b45b6168792738ff1611a4f38e4664df1c1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/452.mp3",
      "sha256": "57394e0d88d56a34f474e0814e6945e5aa5098c59767f3e776d851d31d75ab9d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/453.mp3",
      "sha256": "354239bb70875f72cf5444eb674ce40b8b2242c94e79fc60423865b755506147"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/454.mp3",
      "sha256": "46b825518c9ffbbb44fed04dac6719f775c2d704476bc59d73e434522266167b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/455.mp3",
      "sha256": "765fbfa58e483dd78852fa8000c21e1a8d639ff6fb5ffc0f3787344bb5b035a1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/456.mp3",
      "sha256": "cbb98f5de9f17fc122d96da4385f1b29791d1bca6016950410b2fd3723720039"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/457.mp3",
      "sha256": "cb485fc675c5c411b9e1c3098e09e1b89d4f19d55b4615f711f1188f78a32e74"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/458.mp3",
      "sha256": "79b0b5512405da4f85dd7394683d6165c0b52436c960bce230b7cacbd76b8aa2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/459.mp3",
      "sha256": "59bb59dad36068c64babe7344d1c8258cbfbd6d48be8d86ea38044f48a5b1b23"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/46.mp3",
      "sha256": "550912ab8a45ff163bb03452f3925ffcefddcefcf402ac11ee19fbeac87a5ffe"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/460.mp3",
      "sha256": "066d950a2d023a1759fb379f70106c144efd2d549abe987bafea9a735844bcc3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/461.mp3",
      "sha256": "3590c83e5a125cec9a7989bc04cd37ed0ae90279759ffe859279c62085388b99"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/462.mp3",
      "sha256": "3678f4d42b62b5dd8e752c916397f856fd9bf9ef897ad6b5dae266c0bb4c8852"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/463.mp3",
      "sha256": "ab70df6b924c377368666c82323fc40b15cb3fa4e3522dd26c264c8397c66f92"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/464.mp3",
      "sha256": "c9e244823c05aec2816377ac02685d6921ab9d27c8acd6ccbab4ba9afd3c2a2d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/465.mp3",
      "sha256": "b3eaf091e7158cba0680dfd7725b5fa255d63e2495496c458fa6e7e64cc42984"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/466.mp3",
      "sha256": "6e07a0f9a340b1140a09ae17f00593c01ec396bbe7c6ddb6f3d1d111f7b474f6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/467.mp3",
      "sha256": "ffe2387944fc939b59dd356a22bd0b85649bec08e43b94073954390b974f1f09"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/468.mp3",
      "sha256": "40b48499a86be3ce3818a1a912eea16644f92c7b6f177f96aec34aa6ec6c28b8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/469.mp3",
      "sha256": "aad0a12298c85231e8bd036c22b576e07ab4cbe63bdf15662eea4d24ceb4e193"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/47.mp3",
      "sha256": "18e87d7d0b7578bad5035deecec30e837591d240eba5467e658c6a5c69c11fbc"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/470.mp3",
      "sha256": "20a590c172c062054a0b51e6fa90e71b42c4c73bff12eee12771f77e969f6701"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/471.mp3",
      "sha256": "9aba8bb6f14aa240bbb8c74b240fed853941c0d21e912d410b38f222647f4651"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/472.mp3",
      "sha256": "f51d72b5404f1af11fe1a867c7cf39e776a754719e94e5174a9388227f2d87e8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/473.mp3",
      "sha256": "1d2f446945bbe961e519edb21a5b89173267a6b4567afa6ff89fd4c440dbc68c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/474.mp3",
      "sha256": "cbae987d589d3a9632a5d67d97ac291494215360da00b13705348e3ca9e3b99f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/475.mp3",
      "sha256": "e5cb34a0654c4336eec3915e90e4141dc2f517074f3995b72b9cc8929f6cc3d4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/476.mp3",
      "sha256": "7206382552b0f379200a6d93a44670793d86f3f3d3f877d22bf1095705ec87ae"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/477.mp3",
      "sha256": "0f90d8db4a8d8394044447f429234242c82195c4bbb797b535e42bf874d8131f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/478.mp3",
      "sha256": "7a2a8eb92b0bdb3adf528bfae3dfbb7b71baf5945ae26d905fcf9f1553a95b5d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/479.mp3",
      "sha256": "f3342c5706537f1c91fb727c62b166fd62eb34b4107ea393c3307abd12006366"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/48.mp3",
      "sha256": "412b1592b0a617d326ef28728a5487b6df2e59bb26cd2b1f8f8508606dc78b37"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/480.mp3",
      "sha256": "7e03a82228eb5cc92a70c45b471d5487b3c3cf605b0167ab8b85f73d9d92d332"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/481.mp3",
      "sha256": "9e17edf4504d3eefaa57340aa1b773224383ebe1e02c362c7ef9d3f65da7e636"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/482.mp3",
      "sha256": "813913ab8e6f7b9e66c66a85ec9e22b0c9f3912b911ad5560ed3fa862220aea4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/483.mp3",
      "sha256": "1f0e25b63a7982d282d848d3097d2b83ce2900cab2342dd8cb8968c34715093d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/484.mp3",
      "sha256": "bdb54d9c9ec438f11784af16cdc7a17d86b38f1b4894e4d69b401bbb6287c2c2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/485.mp3",
      "sha256": "83e1709980bdd1163e7133820bb4714d171404d5cc90d3898f55293a7c697f42"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/486.mp3",
      "sha256": "c4c05502f95009ed75ba5b50e73f8764e8db986f11cd90ec117f1ed23a14607c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/487.mp3",
      "sha256": "f32830de0770b92ec709247c909824dcdb1e2777c59931e3016109a46f825c83"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/488.mp3",
      "sha256": "0aeabf37cd57a0433f6e93ee306ba4c03cb513ab8f53e53fd66d91313bb9a78a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/489.mp3",
      "sha256": "516c7b28d29f1f9b36a6bad8b57814b69bcf07302311db6a2860f0ef87968bd9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/49.mp3",
      "sha256": "3d2b3294f9a1b3500e8a7ca2b2567ed5ca2cee63986b32506a3daed3911d4eb5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/490.mp3",
      "sha256": "126718d6ca05070c129c96209178f5230f3a7df282ae7fe0cf0ce716dd573aa7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/491.mp3",
      "sha256": "165496ec414f96f0b69c94ef9458cccca335a911444d84b4b931f6afdf917d88"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/492.mp3",
      "sha256": "03640c08b00236a468994730d009bf575c1251d37c303d75abbe70d7c27bbad4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/493.mp3",
      "sha256": "f7fc212ceb56b59194659742c07108a7f9cb0aad83835b3a0b2aeb7824ec4eda"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/494.mp3",
      "sha256": "8f0f0ad091c8049b439ee24b66ec7ea5f6f231ca87614882ac388e4a7fe8c0b2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/495.mp3",
      "sha256": "f7fc254090ff14d5c552019aff76410719a58910563ba35ac3ff14dc75eafc73"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/496.mp3",
      "sha256": "be2dcdea4ac82eb51578ad253f694f1880c1a1b0e84f08a4c340159b15b95932"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/497.mp3",
      "sha256": "b540aabef6b6ca7b35dde5b3e1bdb7df3c91b2339474255bc862c042cd424d07"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/498.mp3",
      "sha256": "a7f71b17fda71ce6e878d9474e343ee8ecb78d898ab166548f9891813ef7e4fd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/499.mp3",
      "sha256": "fa539d986f7c4214719193a68fa6708a8f72716d7578ba3fcc000276c6494d79"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/50.mp3",
      "sha256": "185af319d3ad6c54a8d370e9e3d4395b2bf4aacca561fd13a92f0de5f082f6fc"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/500.mp3",
      "sha256": "ad1a5a70a8c7d24c3f78a29cea3b183acbcb104323ae058205339476ad138e54"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/501.mp3",
      "sha256": "3b17f2ad3896de6198cf0ca1dd773cf7be2a916a35e5f57099b1f70a2ccfd32f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/502.mp3",
      "sha256": "9a0101be674136a96ae54dc82415fb38314672a2e2bd3ffc2e512038f65a0749"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/503.mp3",
      "sha256": "58e6887aa3d73d2d7e090e4f84033d13f9ca1a91d384031e484cefd61170aa41"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/504.mp3",
      "sha256": "be121974d1600096ec815f984ef00bece7e7656abcafe8071eaf35d1f9c60e4e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/505.mp3",
      "sha256": "4c881c57c9511ff03bf977ab4e561a8dd24031e468a420a1fe4c66bb4946138b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/506.mp3",
      "sha256": "d3faf6a2435503570a36c05841f86714845addcdc0860bcb8823fed660279a79"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/507.mp3",
      "sha256": "7ca91496fb3fa0f0f869ddd8f1d5792e6779f8f1ddfa7aa6fc0ec87aa92cc9f2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/508.mp3",
      "sha256": "39f7b0c5136a954ffc7f4bbe1ac8fbae91c7fdd8d08fa5b4c5a1601519a3cde3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/509.mp3",
      "sha256": "c0a6a57a43dbd8ba0a47fa6f75fbfdd5a08a08b44f2246929e94b82af3e61e34"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/51.mp3",
      "sha256": "82f9a4b3109ebc5fb1bfd7809203cda112f2a2372cedf5f492b8193738791693"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/510.mp3",
      "sha256": "05550884b8726eab85ce97af2e9f9ae7ae2b82125e80decd8d2a2609098a2d3e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/511.mp3",
      "sha256": "140f2e07075a62a6f76164801feadbd4dafe8fe88eed4e941a515ec15c25828d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/512.mp3",
      "sha256": "b68b4bc0b7c8fb22fad934630fecce073b5648a61189d3859adfd82d6515c553"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/513.mp3",
      "sha256": "7e3352a5ad9cd87f2dbafebc2efbe9e77e9bf37053c6a8806785eb2a80ac88d4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/514.mp3",
      "sha256": "7dc1488a93d88b5964e0204e0fb3da1d1546b8b077f91b5c8ca1d991daa06fa4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/515.mp3",
      "sha256": "b3d21a69929898feca0770749c3b067ab1ea31c6f206368ddf28a9cbcffaa29d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/516.mp3",
      "sha256": "e6e213ce79e7881572a6a22fe9f8d275222543fa94679a298b31fe651415fdf4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/517.mp3",
      "sha256": "b05fabde00d067dee4105d092cf60ea75fd9dbcbcbc5fa0f675e548482166dc2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/518.mp3",
      "sha256": "f0919f0c56941284d377769e33c60e4adef3c8a96eb0b50edf2efd0b63fa9160"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/519.mp3",
      "sha256": "9aee1ed170e1fdd4017964720cf39bdadf27147a7eb0da44a0e1d3e1b95cef1b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/52.mp3",
      "sha256": "3fa0d4e42a78b568d7fee34aa9098f82ead373ea05e2a5d79a6233023315a655"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/520.mp3",
      "sha256": "2d7096af40c59bed52a989e43cfe5ce931cc07ca7cb13f965b34eba10e7a0ed8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/521.mp3",
      "sha256": "94cd08169f41eea316fa221712ba7bda79259952d4508f19f4d76da88b2ceb9e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/522.mp3",
      "sha256": "c558fa5525abf5027ce6ae63f257f18c644a7e9df53905494c58b9a936b7c0e6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/523.mp3",
      "sha256": "4abc207f89bae733989caa871af9ca9d2b199d5ab8a45a2cf1c4b1d14f9a75c2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/524.mp3",
      "sha256": "0fb666368fa41c2264cb1def2fc2f80f3dd3163cf84596b75d564aa4752a3fad"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/525.mp3",
      "sha256": "f5ce87fdcf59a8889ba08f8a4e0a83bbff01112d015123f83a073b0abdca11b9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/526.mp3",
      "sha256": "b6fc0e0e83f23ac085f3e04766bc8cbc7732278bdb7de935a7010c2992f87f7e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/527.mp3",
      "sha256": "f809405c7a88e59e8558cc301c4d94099ceff868a8dc77be63eaf4eabaebce56"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/528.mp3",
      "sha256": "0200ef8c09399ec5e555c9e5fabcbba2220f4764f0f4ad16f7deb91ef99b9fd7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/529.mp3",
      "sha256": "cb71dc4b93a2d5bc4f2cb4a2abf8507cf2adbf0937933df89a5829e85d36be56"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/53.mp3",
      "sha256": "4dbfb255de515720b4ca275cab1d863cdc71bfb3fdd329c51378e65c0f49ff99"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/530.mp3",
      "sha256": "b65e95109848fab1f26cafb42c63365e45bbdcc4249797fef74e1752536897ce"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/531.mp3",
      "sha256": "5abe6db4c1f8c8bd60e835a4b6b035344f54956b4ba76f48a78fed46fe46f96a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/532.mp3",
      "sha256": "1e87199a37091702ef56ed0d26c6bc3279c887d60305385bf422f2314fdf2719"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/533.mp3",
      "sha256": "75e6b53902a23576dcf4d921a30b1d9f43a71d6a3f7aa08453cb844ff9ae5448"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/534.mp3",
      "sha256": "bdc907305fca9ddc688461e9b0742ff04acc7e4a4d26da4cd56d9b0ca2cd87db"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/535.mp3",
      "sha256": "582a6311ed118675afe75e35d8fc3eab90dde88fb00a09800bfda657c1300e72"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/536.mp3",
      "sha256": "bc57471acd54f23b6579775006a102b188b1b3657cd85090bd35d9904e376384"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/537.mp3",
      "sha256": "264000729126ff7e3929f11772f93c4f70a58aaf46f148d7a914b828cfc49815"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/538.mp3",
      "sha256": "b707051ac9a73946039ac26a0a86bf9487cab3b894a4bd8af65ed19a735e5a11"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/539.mp3",
      "sha256": "99703506200b64a20084eb9462ff608a895333be0f876202e9292a37a531ff41"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/54.mp3",
      "sha256": "cb4b47613e6f604143e28ca3884ee1436a7a3ba72e30a9e0d1a9f5616753f9dd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/540.mp3",
      "sha256": "14e063c14eb241703a22534170b6d225ed5d5512da5a5b0519d9a0ecbaaea0dc"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/541.mp3",
      "sha256": "b88b07fe4fcedc237b42952cb20591d8ac47d5b23ef259edb2397b19883bb2cc"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/542.mp3",
      "sha256": "157bb15b28fdc48fa398ae07485aff937c7ff96238e04f56dfcc35cd1e0130fd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/543.mp3",
      "sha256": "e5bb67cb6a324ebfc442fa90a2683960e4e3a28425e8e3bf14afd6a0efccbe19"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/544.mp3",
      "sha256": "716399a0ef9d1cd9ca73979aa12e584ce6d1d91b87eb3003cbd2c0f50593b9db"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/545.mp3",
      "sha256": "1fa5dff02c98c7b90af4ba41dbd03b7980b3373fee4c04c97c86433af317f876"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/546.mp3",
      "sha256": "5dd5c57dcdf4267154c5f24552689ea5888134582a15a1610bbe6592fde681e5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/547.mp3",
      "sha256": "cbb1e1aa1cf5b18758b28d7fed5f48c8a120ca357afcecfa80cddb1bf72727e4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/548.mp3",
      "sha256": "bb3d3dec5b85f5ffbba44868c6e99a2df38b75cbcce5a8752c69d6d7582d7580"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/549.mp3",
      "sha256": "b40d9ebd33501e2a4a835baa0f5ba00eaa538dc350d5c8fd387fc883bb0ef5b0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/55.mp3",
      "sha256": "d3e8ca13c66aaca69ed98e0a2d5d64688d2632a36293bd0f9480364c80ba9ade"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/550.mp3",
      "sha256": "c5e54d9669f05d5592bea5d0409ebdeafe6c020053cd40fe403fe607313f80e0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/551.mp3",
      "sha256": "c0f71234658360f164c85b3420645d98806d260374542305f5482c67ed8a065c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/552.mp3",
      "sha256": "9b34e1614fc391e3538b3c73bbcc89c860435da9a950f9360cd497d13bd4ae3c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/553.mp3",
      "sha256": "5f2e8bcc652de717fe4e8b6c1292e6f0f0352393c460a9af4f76520683dda006"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/554.mp3",
      "sha256": "c4703339df741f414ed889916ac48d89ab763b10e91d3798f830cdc0fb49623f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/555.mp3",
      "sha256": "91639c4f1a1aa84acbc3c5f3b15f69f8060e9fcdc3f31d13be473ef059b22ea9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/556.mp3",
      "sha256": "8c4855085c49698cdd9470e079ceae434a03ec4c4b6f2010f90a769156ee9e6e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/557.mp3",
      "sha256": "a810161b6b9e2ff0f48fe66f8d5fdfe21b5cede9b6b9d625d9f1f1be59ba9a63"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/558.mp3",
      "sha256": "979d47f54727cfc37ef60e54d6573600d7498efc48ca95781c2b191080eba089"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/559.mp3",
      "sha256": "65790f15a6a03130ca723560f881ae6cf1c32347490c60be0d4e3cfdc019b0b3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/56.mp3",
      "sha256": "15131d410fb05d5cf4bed22bebc5d84170fb32c46d5d17f27ef2a04c37079bc6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/560.mp3",
      "sha256": "80a628f46f1ffcf62d2dddd79e9bb43040c1671e1cdfe0677e3f8e63a20a23b5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/561.mp3",
      "sha256": "46f4c2c20a16e0a99e3ce640c9ed7f32c3100e6d1522d2ddd190cb984306544b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/562.mp3",
      "sha256": "a471e57b2416d625dcc9234932681fa485d93ddf4e22add6c0ed742126a61ff4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/563.mp3",
      "sha256": "6246b677cbf0868a8147b308cc4e4dbc869e2cc59a96e3b6edc59425d80a0de6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/564.mp3",
      "sha256": "490f456c103708e7ae5f6f3699143e758e5876c4bef11709f21efa19b1bb15d6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/565.mp3",
      "sha256": "0cd0779aa1ce6b14dbe4c780783e8ffc5601c3bfbccc56e32233f1017e855909"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/566.mp3",
      "sha256": "88b2f4e14030b6203a953d8473718829000a882ffdba1deff739ac1c6348e170"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/567.mp3",
      "sha256": "0cf15e51a2477420998827f46cc1c1c261d2f0361cc1a141c78cd5acbf33bd3a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/568.mp3",
      "sha256": "f0c5f6c2c0c705346238aac719858579a60f1eda957feefe32e7f0d2e8961ae7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/569.mp3",
      "sha256": "95cdd17185b44fdfdf7bdb8f487d63f37b8eae90e5f1656b4ef70eadf9b340a5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/57.mp3",
      "sha256": "3745b8f1237d298ad122007e68a356ce6af2d8741815075919e9f93ba745c7a5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/570.mp3",
      "sha256": "64b3f9677d68e5eae0fe92ef807e536aba40dd5e76b1de904301fe5cb725259e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/571.mp3",
      "sha256": "66bd482c1f2ccde9667f4e8dda1aec428b9f22caf66d71c7487342755a763f8a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/572.mp3",
      "sha256": "9cc6244c75fe7092448ca6adf26b1b5536140f22bfd658f72b06da7ee916d422"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/573.mp3",
      "sha256": "73b905e35938da561270b1eb6d0d77383d6e7e7ac67500fd836b9a4bde30fefb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/574.mp3",
      "sha256": "c3c64c02fab3be60a05d75c7717e51792e1dec10f77a3ff72bd5de03df47c934"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/575.mp3",
      "sha256": "42b1402177be5d3d0a188122263fa621ef4b0d6e824b74cc60890a967ed031d6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/576.mp3",
      "sha256": "fdaa27ddcf5b6b7413db1ed6aa7d92a52b081f8798b399ffe26426f76d194e52"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/577.mp3",
      "sha256": "a3b071823d85c2dd73c0e52ba71d89a5dc93882947dc83418d3fa15d25c6a03a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/578.mp3",
      "sha256": "f80852002dbaf7c6654e5563fcfea07bbb5a883b8f12326d7c87a54393d99c7c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/579.mp3",
      "sha256": "353d09e6c9c5c3499a3bed27607ac4724be495e531ad501cd749520898ee7c57"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/58.mp3",
      "sha256": "bc4d7dde6d83077496725e8d8f05d736b1eebac69ef1e773fb014e36b3e91dba"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/580.mp3",
      "sha256": "b5f0e0e05d07a8431b04899b750a5829bddce9de025cfbc4435f36a66c81d24b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/581.mp3",
      "sha256": "27fcbec525d953ca3a9e217da29ff41b607eab4d63afa6a2a536dff2bd21fc9d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/582.mp3",
      "sha256": "b55f628e2efb0d2734085246e16b754c91e1145782b9abfee78f5e99256b51b7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/583.mp3",
      "sha256": "16aa36f5b23e356c1fd1e78ecd088838d89ffcb4e7c2abe60ccd6bf2b354c455"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/584.mp3",
      "sha256": "d9576916f46bb3a4e5cb00c487abe3e5f8e9ed17552cf3574ce7c97a54300cf1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/585.mp3",
      "sha256": "09690ba862bf39d36f0e101bb7e92028549b61c40e11717b06fd84ca8e57cdb6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/586.mp3",
      "sha256": "122a96ea79759f8be5feef21bab91cfa27a929c7f852aa386a225f2154b6988b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/587.mp3",
      "sha256": "797a3c232ed5cbbfa547378795b1d8f887ab9016ada4371f2e83f84d45dc59f5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/588.mp3",
      "sha256": "224601f7153fd53a461be80b470cd93005b821c397bb50b1f220e139da030150"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/589.mp3",
      "sha256": "6baf5317950f46737a7043943b9d7f6a2681c97340f281161327d2b001765d7c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/59.mp3",
      "sha256": "7ceaf8584e478429dfda51b44db2646593f52ab0e6839059f511e76e7a9407f5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/590.mp3",
      "sha256": "6bbd52c112347ae3353e69ea73be90ee2faccaff081b7d45304049900c972a72"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/591.mp3",
      "sha256": "d913256ee58cb5b4cd25e2bc40d6376b9903232c93ae93d696614a05ec219b89"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/592.mp3",
      "sha256": "e44fd72dff8b68661f38bddfffafc54a25ab97b7e9fea83e4b65da14b73c1dce"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/593.mp3",
      "sha256": "d4d4ad5ac1368d82e56226c1825bbb5da9e6faee4c58a5255e2e85975df5d54b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/594.mp3",
      "sha256": "51e55a305ebb110d6527c7074be7ced810dcb5c598e26749343e6a551ff07b4c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/595.mp3",
      "sha256": "2b15515ff371e029a04cc9fd95d224a6b69633ce439adf3b7fcc80dcc66763bb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/596.mp3",
      "sha256": "90bf3811d2b0ebc57f98683f82bd2dc0fd24cf0d10d72debd3911b088ceb1d37"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/597.mp3",
      "sha256": "cd5108ff9d7ab4a3bdf84cd34e960d3dc55e7d5a1ec1e12f0b59958c2bea7005"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/598.mp3",
      "sha256": "90b6afba1e3bd82ffeee30b0f3bfe9468bc35589b7b10e9e1099826b6184d7d7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/599.mp3",
      "sha256": "151ad71a11b3476760eb6b943a116710e95093b9d5fd9a259d97c3b596399aec"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/60.mp3",
      "sha256": "33ca61aa73e546bb6b13c12c0835b27ee88a44e68c33184050ce678510bc6a00"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/600.mp3",
      "sha256": "9b077e2775b655ccd6cbefd158135f1e465e025d8770797a23be2f5af70b5fbc"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/601.mp3",
      "sha256": "b15e70ea540a3bfcc26a1b3e9a354a184b5a9a96b9c5978e2f1a17b4301d86f4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/602.mp3",
      "sha256": "a0db48f8a02a7e1456d109123c009188c1decbbe30be97cf02498a109c8eb28c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/603.mp3",
      "sha256": "b8f043dc5ac5cb6d7b4b36fd1a33a81dafea1d30b7a7aabddc69f2de3b546078"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/604.mp3",
      "sha256": "715b43abe48eef3a6e08e4a9affd81ee667eaf2bfa1c17a3c6575cf8c7052f4f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/605.mp3",
      "sha256": "fc67ff84ae55f343b9d256e541cf50fd6fd82ec5d1aee72e2d7f62391f3e1fc3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/606.mp3",
      "sha256": "966da9bb795329efe16e8fe7a3780a7c45d6acffd40c7b691bc6e32e6d3d7bb5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/607.mp3",
      "sha256": "658b983dc0333fb1c7b71b515766aac4c1104b36f17c5b6147dd4b350757f40e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/608.mp3",
      "sha256": "45edcef09f170a294ff55ec9ea941e0a4a333ddb7572d55cc7bfaf322f8cdde6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/609.mp3",
      "sha256": "4f6fdd1ba650a28e47c8d110faef966b5b9bff795cb5a237b8b7621a787d73de"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/61.mp3",
      "sha256": "b9873f07bbaaedc3e3c2738df8983577ac522445beecbdf2c2317d830909454b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/610.mp3",
      "sha256": "13d263100e8500aa07c426b4c4350ae0f1b1f36a1871b90b2c5c8001bf6c3b76"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/611.mp3",
      "sha256": "792997cefdcd48b016d5b6015394a90412ea3e77cac89b3f0845e13d7ec1733c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/612.mp3",
      "sha256": "386260bf3c1790372253dda7a5e435fce23fdf496ede44ce1e849616dc957bc2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/613.mp3",
      "sha256": "98ecca07955fb7a86c14ec1647bdc2566f5492216ab3d3e1a18ac6be9d4ca61f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/614.mp3",
      "sha256": "e156e6beebe9a77388c7288c43add7cdf8106a51e283343d35853648199fb832"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/615.mp3",
      "sha256": "f686973b661ceafc81e934ab7fbbd2f2ad87b80a91c06e84dd547f9af438f058"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/616.mp3",
      "sha256": "8e0134091c141b6371974c0a8b71b9d8768a5cf10dc817f4a14a963f50bbb73a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/617.mp3",
      "sha256": "2aeacf0791e60535fca0560f3060e9d72db0837341012e0a6ace6699eec2d3e8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/618.mp3",
      "sha256": "7699f788c7db3b4594c3cafce3ad366b27dfc32e7bc12faf050841c133be3dc5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/619.mp3",
      "sha256": "828632ea96261be43ccd0b1e2d314d340c8feda95d0f5aadf4368788c7e02bf4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/62.mp3",
      "sha256": "ebf5a749c88685ba3c29e75879227d0dfd6539be04f773628ca382f74497be23"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/620.mp3",
      "sha256": "ed6a554c7ec9f53958d77b59d7b8061f8494e8f2c7d40596306b8884ed8ce7b6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/621.mp3",
      "sha256": "a905f39b4cdab2f61987ea176d7a3df7bef3c8f066e4a702d921fe4d40645f19"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/622.mp3",
      "sha256": "9dc071cc9896b87cbf412998c10677788c369875701ad72c5a41459e88531c19"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/623.mp3",
      "sha256": "531163dc9fb6c730e4348beda8c924f57ab12b0d58fe1fcc3c77af2b3dcb89fe"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/624.mp3",
      "sha256": "4b44cdd12b559126ed3e18d30e1c2eb91250fcfd6bc1acf8542fd85c4137bf19"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/625.mp3",
      "sha256": "27126b04c158a28d2392842baaa8f2c415569c8b8aa9865ed6a3ec13b42bbcc2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/626.mp3",
      "sha256": "28eaf5c25a81e2be6a111edec518f9eebfa1cca356bfc2e61d3703a499a4ccd0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/627.mp3",
      "sha256": "25ac9dda3eec226f826dcc344843871368d1025754c462589e246609a8fd6a7f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/628.mp3",
      "sha256": "567c47dc802b7f719bad88f8d7acaa5871687fc6bdb01a8162a02c8bddc0fe85"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/629.mp3",
      "sha256": "c136f59fc82c0e94ef3f40bc8922a79c7cccbd114efc54141758e39f41c62aef"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/63.mp3",
      "sha256": "bac13945fbe6db131fc170de6651c5470680a8326645f5ff76651b1e7ccdeed6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/630.mp3",
      "sha256": "fa61c493beccf4e90f0e981d3f88cd7092a83f6011a5fd1fb1c9ad1b355b35b0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/631.mp3",
      "sha256": "c77aa2a5a5bb665e0e590e4bc603de780c03945bbb3a8fe8ed7ae14c7dd3704f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/632.mp3",
      "sha256": "915c3885479fb2955dffdd8ab9377364c8f34e6cf4c99c5b640112fcaff9b03e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/633.mp3",
      "sha256": "daf3f74a2db297d884bebaf0b9a7a33a8a9fa6870bd3e16de2f0799c2c979eac"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/634.mp3",
      "sha256": "93815508cf0ae973ec1cb020792c51fcd7e60bddfaf60d14296da0cedc87f825"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/635.mp3",
      "sha256": "3186133315c43f46a3291299c1f3014cd5d6fa852cda311668099781c078b3c8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/636.mp3",
      "sha256": "67b78503091ee93b1e80b8fad51b1293ca5e2bda6825a36568201cf1867ca515"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/637.mp3",
      "sha256": "53f8b4245b961d72f5b4d4bd2f6832d3f2491f9e5158157f54e4158f9505bf7c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/638.mp3",
      "sha256": "ff64e4060ccb8528ed185619bd4f25f7278d7d0e7f3f269f00e4df45feaad04b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/639.mp3",
      "sha256": "83bd54521064edeef991f1ba14a79855f9b797436ebf606ba8454136b710f0e0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/64.mp3",
      "sha256": "a76cdfe35b5917089415c222f9999f748ca995a387ceb7aa4049af4e5eac5250"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/640.mp3",
      "sha256": "db1eb26d6b8b91650918e468b726f2a13fd714640905baa819391ac18ae8045b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/641.mp3",
      "sha256": "4887e204d002117f50069f42fb81476955a2f7d622e5bd6847bb307fbd1b19e4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/642.mp3",
      "sha256": "9f0b7982820b6fab7a4b7a9b92e738151f1b60971e4834c3b9ba54e7c8124098"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/643.mp3",
      "sha256": "d921209ae588cbaed668105d701c0de70da07ad30c33e7dfef000b77024e7a87"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/644.mp3",
      "sha256": "1eaa17f3b130053cd35776dd9bdd89d788201c7d799682ac546396a11efe50f1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/645.mp3",
      "sha256": "7c05138753fff526cb85b62ca96b270e31f01dec97c0e616329a6bf8e3ee5c29"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/646.mp3",
      "sha256": "8292453e81fd14162e8a7de85c7c9595230ce0a90cedc21598dd0d3f196e844e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/647.mp3",
      "sha256": "f465f86a0ca544bd7b6d4b08f30e3a9bd5397aba7b709e5683907effea49351d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/648.mp3",
      "sha256": "b4dd9ab1c95a341c343f61674257b3bfd6fb6a66526ee94d6a8d1df6cb3f0531"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/649.mp3",
      "sha256": "f088b34da28fb6136918e507a7b558851ea83eb55e89f0370be1ae5614782845"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/65.mp3",
      "sha256": "15ab275d89f074fb6a9aed53a2d7797f335544d405e5b7497f471d558747283d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/650.mp3",
      "sha256": "c4180831ac449c24e4b37d339b8c4b76fb9b2ceddf24ffef7917428385146097"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/651.mp3",
      "sha256": "57258a5b7b10eaa1d5d12dddc69db7e69d28fa10a5ba8f664abfcda68b91c59f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/652.mp3",
      "sha256": "2389bbd1b647e9284e204b7cee2f373cff80f2548cf6d716f318315024fb2061"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/653.mp3",
      "sha256": "4aed8c7e510be6ab9e1a026bf09b663726efc35bc0e26ddd1b779a151f79f246"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/654.mp3",
      "sha256": "0785492ddab803a91e3923fda9405a4fd1ba9687af7253cf6aa80a0c645834de"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/655.mp3",
      "sha256": "de90bba49660936f7ba274267253c5e23393ed0c45b7e683b532bbcd97d920e3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/656.mp3",
      "sha256": "676dece536aad78f91f1a5c07b36134374281e4a0e97ad151d60001040c97ef2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/657.mp3",
      "sha256": "231acc1e169082cf385559161843a266c3c04c1585890d8b176858b052e1507f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/658.mp3",
      "sha256": "53016abfb81c513e35914060d8d3ad9abc6156ea46d54992404e571ef14f4401"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/659.mp3",
      "sha256": "6ec64c3707e22f9c72b23688106739ddabdbcd5020c5d616460be3dfd8faf120"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/66.mp3",
      "sha256": "3c0994fa65e763bd75de311f3a88f8c8c4cbbc423eff30034971efcd8a1d0da2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/660.mp3",
      "sha256": "813af69a30567be981ad70b14010393951aca058fb98e6522de2aa6ace96ee0e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/661.mp3",
      "sha256": "9c920e8c4f3fcd50199543ec95ff7c7d6213a855ab032b6fc021a81a623327fa"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/662.mp3",
      "sha256": "74d25699168dab00464fbcacd629173053b2922475d2b1b707d7469bc74d0882"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/663.mp3",
      "sha256": "ee50a75ebeaae692715a9fe387405463d4573df47d7a56458f6b1caea17b5736"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/664.mp3",
      "sha256": "0d55ff0dcbcb6fe8fa623303b47cf991c500d84033b1d15b5d22dd4a8c71b5a9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/665.mp3",
      "sha256": "34faa2441cf2b8ad59dd79a047f3f0cbbc389326bd4ab8a49b686969bbceba3f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/666.mp3",
      "sha256": "70f25d3a9ea349e14fa779086ee2dbc46fcdbe570d22ec90f0071c5643c9c0f9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/667.mp3",
      "sha256": "495e22d6c3f763bd7454e8162824b4cc74f02d53d5d831b94e7a535e7edbd628"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/668.mp3",
      "sha256": "1e767876f55e770eea71d9809c6649cf7fd5cf7df83d4180a5a82da1946d2905"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/669.mp3",
      "sha256": "4dee5bfd1f53077315313965580c4c0fccc3afcc404a1bf22d3770e4500ac73a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/67.mp3",
      "sha256": "8586785651badb5c2661e8fab84326071e641dfa14560df52ab603bc1508164b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/670.mp3",
      "sha256": "541687f29620aaa9302ee1437ad8a91e1ea45e8e3d14307f712baf812fa95fad"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/671.mp3",
      "sha256": "4eae8706fced10383df64991a3c32884fae6800d4bea29faacebe532df31fe12"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/672.mp3",
      "sha256": "f483ff7f5ed57a21222639924f4c4081ed4e7c200a74df7598b7dbfe0e75cea8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/673.mp3",
      "sha256": "278b6f166da9736c65f85568b7886d18ed294291c41d492501c78fbac4790bd3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/674.mp3",
      "sha256": "47779798f295b9797f7fa7f973c25bb95959a5275bebb038ba8e7ea62e88d3f8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/675.mp3",
      "sha256": "fad7e79da1315aa272a2eacf13150a9e2d8c08f2d28a5436cbec3a2bb9ffe121"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/676.mp3",
      "sha256": "1a44392e541780aee4e492cb98eb880358755e5f7f06783a5e6538811301a7d8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/677.mp3",
      "sha256": "76ab7b82876d3a5f0f8319664fe995508155653a69751448a78d4dd34aaa0d8b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/678.mp3",
      "sha256": "ed5a7ab863778ad24e4b606aaf7f24d046eecf7cab6438d34f1a69d0b9c8e0e1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/679.mp3",
      "sha256": "02367f042214fbb792d0103d91fcb65483be90a00f6273f5efda43e0103c4be2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/68.mp3",
      "sha256": "482f82849c3d5441857d8535a02e3d5ce8f9a64b3c41cec16187b29455e5c2c1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/680.mp3",
      "sha256": "7b8394dfc7a339b270053ebfa2f26e3665bf0bb48d3d794200f0bf952cb61afe"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/681.mp3",
      "sha256": "bfad10b9c030c162cfd91ff762d1075f1bf705f203001245779c19163fa753bf"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/682.mp3",
      "sha256": "eda4a0898afbd7e93af20a2428c3f20734f47d2c966010ea390cfc86ff8c1d1f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/683.mp3",
      "sha256": "328c79f461c66b28a3f55bea89311b6db072111aaf9deaa036a24c9c633e866b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/684.mp3",
      "sha256": "dd4bbac8893c89a819f26e2185724b46a19856c7c310ac2e8bc0699e4cbba93f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/685.mp3",
      "sha256": "335b889c44438cf59ee76b261f361301f51e42d61afdfbf8c054586f3ee960b0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/686.mp3",
      "sha256": "cc701d637dea8ad1d32fdad2cfb1ca4058b7efcaec8bc2b1d8c538f45fccbc38"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/687.mp3",
      "sha256": "7ba991f5b2697ff60f10f94fc031aa8ed582b97aed413aae19c1683ab71adf69"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/688.mp3",
      "sha256": "6742633cc538834ec55fdfcc55239b8595eac313284e43e69c625400b0e0a004"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/689.mp3",
      "sha256": "0b3dae584eb895559705bf224dbbc32b26c2793ffc4374e7bee94d6c71254cbd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/69.mp3",
      "sha256": "c893bca612080214f4ed67ae01d3be3aeff60f143f1645184b836acf625e201a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/690.mp3",
      "sha256": "a4d9e5b0b804068277919c37b6d1635f50ebf011c2e426ceb4dcfe50412be0fe"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/691.mp3",
      "sha256": "90fd1f0c02c0669a9673afe89a343d2d138c8def7520e4c39c80d8cca2f0ae2d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/692.mp3",
      "sha256": "c957c866bbd699ffd5cb15d732b88b521ba81c5330b9cd763c9c7d348b56343b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/693.mp3",
      "sha256": "5e40c503195bdd33efba42a3d1a41a87170e8a1d6a4c732af00c95c90cd78003"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/694.mp3",
      "sha256": "e47bfc25eed73647397352d07ddcae28f15acfc44c89ca859c4931b9b0f4a4b8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/695.mp3",
      "sha256": "eb36903a678bf39e21cf6811564b1a13d689c66dd918cd5e6396f20e1555f5bd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/696.mp3",
      "sha256": "0697c5ccac8c2eaffc0e0451ba6cb1703e27056ae8eb656aa7daf19e7505bec8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/697.mp3",
      "sha256": "e455038bdbd5c04be724e6b31fb3a138c94c07d3b6e54b0efd43e49476972aa4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/698.mp3",
      "sha256": "dbdda9488bab7dfa729d51f50690e199b1ed87396d43c9fa059500875fa36ec3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/699.mp3",
      "sha256": "314c405ff62300e50d9c702d48543588e4ecbd5110d36a2e053ebe0e37533f73"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/70.mp3",
      "sha256": "09ad979ed6a99214a88cd1608bed175bac3cc976f986e1be015a1122c370aaf7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/700.mp3",
      "sha256": "e0a4d1b36234055c2093fa9fc442e4eb474b4538793b262d5729f82d1ec13887"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/701.mp3",
      "sha256": "8a988f93cd1d34bd4bec483b9aad1d47226a86bc7f9bcf7d426ad6f945c58410"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/702.mp3",
      "sha256": "3091825bd785f239f0aa66e29e445b7d6e7786899e05e706a6c01907395f7187"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/703.mp3",
      "sha256": "ed247a81506142b33f9e04b2fce1cdaf140563e732c761ff3f78ef4bf3ea22e2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/704.mp3",
      "sha256": "ca66db5f6810406d7f13051433ae894a57f68dbdfaa02e68e69365dacceb3372"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/705.mp3",
      "sha256": "53fbc407970f602d2d82e4cc416cd505952b86698e6fb41960d61029061c90ec"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/706.mp3",
      "sha256": "56d716cdbd59d52b1d801606780c0ba25ac2ad773b17dd8341c75255c0eca90c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/707.mp3",
      "sha256": "f87f7b67da5dd13125950a7c4d81d69720c9c9dc4c166cfd425019a262d85d1e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/708.mp3",
      "sha256": "c27fbbeb1aed80b25427187d405f15634eb3f5c34e56b87cc4b0679676ce6aa8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/709.mp3",
      "sha256": "12ef7e6d39ec9148f0b0ef4563513c1deb9adc5f9a4ca52a65b3a3de8589b3b0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/71.mp3",
      "sha256": "90a195132864122e0d63914461917b28370c05c80be7583b0d3482013e54e4a1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/710.mp3",
      "sha256": "b10146f19eb81788ea503b50d9c187f0abf94b512a9c38850524272b4b2588e1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/711.mp3",
      "sha256": "bef4db3f2a42f35956e2c3a1170618c9d29a6523d085470272fe5d167ae6545d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/712.mp3",
      "sha256": "ebca74b09b13d1c1a92ae3d8cf32455664390a86a629908d67dc9a9a82ccfc0d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/713.mp3",
      "sha256": "c9cd8a612eed48333fe73621d2166b983be68fe011cf025261204ab3788c672b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/714.mp3",
      "sha256": "6607a9312e9bf5283a4fd45a3c3cb4dafbfbd00337b8019d486e06eac36051dd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/715.mp3",
      "sha256": "00d8affaf9982b2fb0d8b7920c3de7ecc58610c9637e2a0d410b4bb60e3a543e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/716.mp3",
      "sha256": "d553705d287ff0e0290e03844ba1ea7f18f4f36a99fb2380e2c7c07ecc555a70"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/717.mp3",
      "sha256": "8f43f3403abdb952148be9cac956e134a16efe30110a2304a6980d5c83193459"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/718.mp3",
      "sha256": "ab9e7c4b86e9c01d473a5e3a517c5b43557edc8adf41bb28a076d6ed88f5f67f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/719.mp3",
      "sha256": "e0d52fd68245c471c2c12298b3bd667a2f261b586db1d04916688bc1b95874e9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/72.mp3",
      "sha256": "3b3fe3d5a6a223edbbbab74fa8a49e50f7d4df9cdadf2553cc7c98fbadc79289"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/720.mp3",
      "sha256": "8af1a064e76c4cd2fef27c49603de70c815320ca360762ecc03119a84b8c18c7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/721.mp3",
      "sha256": "ddbec5e92ed4bce38027703d9dd752ee710a80139e918eb53c0a0d7550001489"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/722.mp3",
      "sha256": "a902be1316586e03e224b99be53f3fa108670e50fd59111bcc4376e3bb6720f7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/723.mp3",
      "sha256": "c4a9a04882e3e8f93b291df76d447ed5040fd1a03ccb74269029781208de7f91"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/724.mp3",
      "sha256": "e81bc486f8d9951068d545148668d9933744c3c06eb32cf36a6e070f9a18662b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/725.mp3",
      "sha256": "5a00bfbf0281effd592b25ee1f8e4e1a8f2a4be82abfed611a3e9d49d1b39dbe"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/726.mp3",
      "sha256": "ae5e8b8948a307d6386d1a2e2a39e0679d67b65be92689b6ede797aa85846826"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/727.mp3",
      "sha256": "94171265f96f7686803bcadf6bd975ca53003a0ed82dfca2bcfa12328f457368"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/728.mp3",
      "sha256": "866499ffdc50226c751198a58dee7fc5e188f051fb7aa4de1547879b639b98b2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/729.mp3",
      "sha256": "af27ec5ea17123d0d265af9429be79bf742bb501bb46f4022868f996156c78cb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/73.mp3",
      "sha256": "3d4d2233c4b3e5342b620519224e782c5da46bd6f4f4b1860d78562e83945171"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/730.mp3",
      "sha256": "da1ba3ae514d0dbcc5c03a8f5a27ea46311fb9a935097d35f8e74dba77943655"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/731.mp3",
      "sha256": "98bf3bdd03784a00032bf3f2d304fee665f96c7a7329f13aa33c0242ca2c3517"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/732.mp3",
      "sha256": "c92de5542d284f97d7c2abe4e315b93208403915e9b9feeb41bbf3cb7a162d8a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/733.mp3",
      "sha256": "0ebaca8e4db5fe28d61c4af33365150d92c34880f17cd20f897b4d897c37da8f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/734.mp3",
      "sha256": "adb05839c89ccd5dd2d7b306c6a35b59c77f69bea2d423dadd7386cbab438e2b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/735.mp3",
      "sha256": "5f473b85efd0e18016ee998ab971cd2fd0fed8fa6c4d80da0bb2a205f7075df9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/736.mp3",
      "sha256": "5ae7c9c4059d529446950216000dcc4cf455f38f737dc09849bd7eee782dad99"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/737.mp3",
      "sha256": "8e379ce9c88be392eb09486314e65b01f7f9708461bc3c2198ec63697b39ea8b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/738.mp3",
      "sha256": "fdf84a58d4bc5cf5c4dec7df04b1665a5fa09a3dc1cc46aaf62b0e8b8578d626"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/739.mp3",
      "sha256": "a60aa2cf2ed31b49ea4682ca7ca2fe798a8fdeeedfd1ce6714769f48b2e78a02"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/74.mp3",
      "sha256": "3d33d36994607e1ccd682a64db43098af9d8df948a5e1607597dd8afdd4925df"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/740.mp3",
      "sha256": "75390c871d4a5d8e9e8d811a750d917acf76428e1e5cb88b2339b244c7561a7d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/741.mp3",
      "sha256": "c1a7d77c347628d8a882eeb154088a4fae80d39021f74478ea3a6a0ad10700e6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/742.mp3",
      "sha256": "839cd759b07281486d70b8b0b457d27ec5d2289168f815e2329f7264d8494944"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/743.mp3",
      "sha256": "71b09a056be99a24c3cc66e520889086ef60ea0f803cdbc347799f880ee81db1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/744.mp3",
      "sha256": "589f667bb9a790d70d4277bdb32bc06ec30c0c78d169ae9931da4729bfb737d8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/745.mp3",
      "sha256": "d6591cf68099a6bc45425fa79f7f304837bc5bfee84d4029dcc623c17b6dba55"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/746.mp3",
      "sha256": "de9d95fa9828bbec581ea4707abc49712e09574be1e262cf15f589cf6e4d0f30"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/747.mp3",
      "sha256": "b119b9718067837acf8ece3f972381047d5a30a9e929261eae2790e3ea79d091"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/748.mp3",
      "sha256": "9b14c137eee9880a8358ec965ab617bb7a386352cc1a8e30afac64410fd8cec2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/749.mp3",
      "sha256": "520662d62dec63ab4cad2952c08d87ff47779d5618729a877cce02583555b90b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/75.mp3",
      "sha256": "9df8f56d3b469dfc953e3fecaf1c66d5bb894b80cb50674af2f2129f32bf1cb5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/750.mp3",
      "sha256": "e982b4e4b77bb9ea5b940c785ed5be477855945a7812cde33b0bb769e6e79e5c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/751.mp3",
      "sha256": "aaa45576b89b9b8b0e61e7a811f6f37b8148b4aa1ab5f0b3fd7cc17699cbbf5f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/752.mp3",
      "sha256": "03381342a75303e408ad71726b72c8ff438617a4782b393411cb8a5f6398673b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/753.mp3",
      "sha256": "43a085848a868d67d0d19f2bfcb34c0d5843cc9abf5b600291ac0f05d151a9fe"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/754.mp3",
      "sha256": "8813837e82d998e7389e1fd7f0b4d9e5455be866288c7a36fcd4403deaada171"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/755.mp3",
      "sha256": "7968b51c49117391ebe46a26f95541eefa51a91f646c227b93c6ff6b570b1c42"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/756.mp3",
      "sha256": "c5dd4685d6ce2ba21c322ab2453d328daa0798a0c3a1a432faf7c609fdfa2c61"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/757.mp3",
      "sha256": "4f934402c6525f9763d4d470ef616b47fa9ff2ba45665f1f54203001adc6b47b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/758.mp3",
      "sha256": "dec99e952640f1c46f103b9a525af41102492829c46551fe1b078ebbba527391"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/759.mp3",
      "sha256": "1432005d10dd0c1e50b908b7934efa0ab470b261daf80fd278d5bac662cb8614"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/76.mp3",
      "sha256": "4b2e6422dd3d9567c3f01d36acffec4b7bcb954c00f6cfc2122c50ed662f71bb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/760.mp3",
      "sha256": "aa9a8873e0fc3bceaf9dcd067903ac5442f91b243f15b4074955999780403dc0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/761.mp3",
      "sha256": "6615eec1ba841a95e9392fcd811aea4704290d1f312949630426c2110237d553"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/762.mp3",
      "sha256": "cb02a6552fc9819ca47d54268651a481776e40a7c7f22aa621091bb24c0f932d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/763.mp3",
      "sha256": "5f754e5bdc5c275c18021d149409b6f760aa1304d0bdc5bb70fc37848b7bec4f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/764.mp3",
      "sha256": "606a1c52a3ad5a472202bf3931f89b7b3641d1af59037ae3189bba59ea18a986"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/765.mp3",
      "sha256": "9947c01a9fbe09693431cdaef94420bb97770f344764bd55caf74854e7cfa173"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/766.mp3",
      "sha256": "4bad4f4f08b10b171f063bfcc8f9ecdebfdfca970a050421c64cecc937c229e6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/767.mp3",
      "sha256": "e32daa4ffda668d69650c8b1cb4254c0e977a4f4f03f0c2e8c3c7027d5cd5103"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/768.mp3",
      "sha256": "799d721d9e5b001f5caa30572d270f4105a821671cf5f3bc75427a424b33f49c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/769.mp3",
      "sha256": "ee6a6a71b44e166193c8580c28c630d80429890e7596c7279ec72b021ece069f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/77.mp3",
      "sha256": "74c70f23bd18efdbcda4c6360cd32faceb322394d1e0da0c77e1bc34975bfe52"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/770.mp3",
      "sha256": "70f47f5beba9c01e9fc9a605414096cf6cb9948bbdafd5eeb0cce3f9ea926ff7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/771.mp3",
      "sha256": "90c9ef58980a0043707f376a0ff028df1dfc98f1f03a9bad7bd3a3981e796155"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/772.mp3",
      "sha256": "b594136811f3693af7bcbc35bb7e626976758285ab5882fbf40988186073fb4c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/773.mp3",
      "sha256": "dacadc6463fa32f438ef5b80056bf2cbc97c9d9e5f177a14d956d0de6018f526"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/774.mp3",
      "sha256": "5dd0fca1f34b89d55a4bc4d1a749cfb03fdbbfd2b38ac89d9e7a86e96bbcc578"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/775.mp3",
      "sha256": "2d24e4676b9468be9c7d1554d30e492be0e0564a6fc1c162b5737a9cbc030df2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/776.mp3",
      "sha256": "5308a87fdcba28c03ec3ebd8b304f89e5bd32fcd8f11164e21eb99dfd33847ff"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/777.mp3",
      "sha256": "891fe26d68248f068f2e9654162db78fdd91f29288ff5137b94896ae1f67d83a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/778.mp3",
      "sha256": "b434c966230bec66eb0fda9660924c6464594e7236d77164accefe591dbeeae0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/779.mp3",
      "sha256": "d8a0e65afec32bbe68b701971b947732a3c83b41f9415364a68a000657f51c46"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/78.mp3",
      "sha256": "34a403c3cef2c3df61af91876f146db4e2d2cf605102bcdf47e14f44fc217039"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/780.mp3",
      "sha256": "b218cf4524910a4531467f63529826c9c96090a95584d42ebf9c96815199b5ac"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/781.mp3",
      "sha256": "a5db3996a3efd61dcd471693989ac9a6e3935dd340c3346a80ae0e5f9a0b2922"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/782.mp3",
      "sha256": "1ef8d81ab8e5af5166a8e3daf88d7096e25f948bc924cf6c1e184000e7f65225"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/783.mp3",
      "sha256": "3b58b8519f46b75943d0e5bb240ee1bce5f2d9b56ecb7b9fd68553960ba07ec7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/784.mp3",
      "sha256": "6e32253e0b934b12632f985cef597df8486e0e229018d5324ba698a70af417e3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/785.mp3",
      "sha256": "55bb2fb29341714c8d93240bbd7e3efd7144e95b881db1aec86ddfd5de4a4d77"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/786.mp3",
      "sha256": "68154ce61a7b21287fdf7139a3bb6a598a49b6e796017c934db76d12d5e77e56"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/787.mp3",
      "sha256": "05b18628365b3fda1479f26e66792f39907e7c91b0cd248f39fde60fef6e7126"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/788.mp3",
      "sha256": "e9028f4c1bb4ffa9d884cc402eb0340dfd1501ace2b64c6792d9acfb1399ddc0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/789.mp3",
      "sha256": "01223e100c5bb2cc448d70ed2f7d219ac83961e43a90ef599928d2c2024e74a3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/79.mp3",
      "sha256": "01987bf56492125bdd17e30a885242ecbebcc996f04fd45cb660f52bc83de1e9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/790.mp3",
      "sha256": "36cd935ee0bec06429063ae08cfe261723a5e0255bbeac6fd6c985fb7f483978"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/791.mp3",
      "sha256": "1ceb83f5c73ce8c11c0c614938a860bbeb64477cea43218894c638efef91c697"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/792.mp3",
      "sha256": "c2a23799b7558f8442bc421a3890ae56e3759507a2aa806d90bb069eb86941ad"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/793.mp3",
      "sha256": "feb003d32aaaf563e6cd6a397999a2f716181d01c31bec411b4828d9d05c0ee8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/794.mp3",
      "sha256": "dc5f944070f924d713f4cf1af07cca038acaffd7c7319c1f67c48fe880ba0c4f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/795.mp3",
      "sha256": "631519dfa6092f82477197f1560f5635ff5a9397bfc14affabc530e82aef3ee6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/796.mp3",
      "sha256": "4136585c9cbead393a9ed852e96df13f62f0c9220c9f42be7a76d82b91f1571d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/797.mp3",
      "sha256": "49af451d796b531ea3421407e6778bdad7879db899c3076ccefcc01270383a04"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/798.mp3",
      "sha256": "9b9d764c463a622acdc684e7ec6aaaadf6b61c2b939fe67546dd3c600c20a14c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/799.mp3",
      "sha256": "aee8983682e457781f1650f52df6acb1af9bf6095beae17d981510e2268f4ba1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/80.mp3",
      "sha256": "70d286250b589bbb220575561ffcf9ee40a49f5738b1fc5d4ba8795c8a5ed9c0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/800.mp3",
      "sha256": "ef66388ffd30f4754dd35fe402ff42fdc67ebf69f2b961c2ed871b6fea605b11"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/801.mp3",
      "sha256": "d2f58edc01e7a2d79562031a59a02ab846538098758725b8adc2182473b8b0a1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/802.mp3",
      "sha256": "fce179e33843e138e8ef86fb34197bf4da6db5e8590955833eb0b640bd2afb6d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/803.mp3",
      "sha256": "93de0900428cab134ffa03e8db5312f4d59c306ade4acf29432e496e924b13a6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/804.mp3",
      "sha256": "eff412e8950926830f941afbd4438ee11274eaaa00a2b7335b1e439d424bac23"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/805.mp3",
      "sha256": "9fac0ce28462d1fdafb5e740a5f87dcfa2b1d9d8421f6f5d436bb4bdbedd883e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/806.mp3",
      "sha256": "e9990eae1be6c058ef4e04a9831d795018e9dd1c3151a868f8a56a816d5fb750"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/807.mp3",
      "sha256": "773d257aad575464448dae3104f3d1c38a5021d2e51aef693423158f0a827432"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/808.mp3",
      "sha256": "c91067d3b5fd66043a57830d2ba181a7d08700756d8d0607dc34c7ef184e4093"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/809.mp3",
      "sha256": "f34b3b24ca4e8b9c0224f45f63e0888008c5435b0f9fa93c15e8e49b80120bd6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/81.mp3",
      "sha256": "b221b6d62b91fe452bf9b041e30bb7293ee9cd1191dc9f1c1e19f4d400150949"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/810.mp3",
      "sha256": "0faf65fc1c0bad9736b5125f340ad770daf20f61577418b0b5fd6049e9b90f3e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/811.mp3",
      "sha256": "3f2046ceb9ab8bf2da61c568160b7f9d769dc1c59c644ea5cb9c1a0ccec6e65a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/812.mp3",
      "sha256": "1cc64e7418406975b51f14cf708b35e564d88b81c013d390ac7eb2100392bc52"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/813.mp3",
      "sha256": "de72a96ebead1cd4c670cc64809ad462958b59e222dbb07f56fcb8320eaa67d1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/814.mp3",
      "sha256": "9947c01a9fbe09693431cdaef94420bb97770f344764bd55caf74854e7cfa173"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/815.mp3",
      "sha256": "867b2f3b47dfe912d1477e001d3f574fae1fcebc6fd21374b7b4b321cdd68695"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/816.mp3",
      "sha256": "5ba02ed842147fe2b6afbc125261dcda239088350757ed7f661f9743f435d7d0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/817.mp3",
      "sha256": "e51ff67d4d4f4a91ce123055995e8072b99bc57c728f7a49b47158d9f460868b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/818.mp3",
      "sha256": "b154b526985b8b1cba376668d847ad73741b71b212b075fb0604a70496333acf"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/819.mp3",
      "sha256": "c0ebebc61288291cb51fd4a707e6998f9025d979b5806e2cdf2dff2a90221a31"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/82.mp3",
      "sha256": "9ade5a00a094f09dc80c109a67932aaa2669b37bf662368792d13f9cc76b20cd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/820.mp3",
      "sha256": "20f318280d1ebeaaaa03c96b46773888757f7fb6e15d3b81cd6bb46ca547733c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/821.mp3",
      "sha256": "6ca71390281a5e6faf5036a2148197f45f28a5a866e3f6f37a73efc0673a03b7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/822.mp3",
      "sha256": "892daea89c26cbcdd470555e9172899b868860ea2473eb9d38203d139e763421"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/823.mp3",
      "sha256": "00affcbd7a9fb6e05e9e1477a64edbcde25848f399ebe12ec6f27daedd1c81d4"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/824.mp3",
      "sha256": "b4d9fa95da64df8523d9a349148a954ddf4a8b6fce6c3ce2e1730303321ef2ad"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/825.mp3",
      "sha256": "21fe83348194c2dee308676f95e626b9817939795a2c520e6eed4bf1a423d640"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/826.mp3",
      "sha256": "bf0ae743b0e876b8baa7af3fb68bc75f1f5126a4c54710d52ca2ca24a2c61ae7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/827.mp3",
      "sha256": "5be4a00a7222c106e5ccda6abc404cb7181b73dcc43375d8efc111cd5e61d7fa"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/828.mp3",
      "sha256": "a3528945ad5cecdb613eeb3c0d81c2406e5fc0e35d9e7d01b2aaf4ef2d79ff72"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/829.mp3",
      "sha256": "7bd3e3e5757ee5a29e5a300c872b5b840c23a430ec353af2b17776b478b5b71d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/83.mp3",
      "sha256": "52af64b1f3885dcdbad5645f819de090375a42f20b2000751615571819eff202"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/830.mp3",
      "sha256": "000ad2c95b2c849be4279f17b27596f766d7d5761bd84d8b918a064df701685e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/831.mp3",
      "sha256": "97d3f5f0ebe9cac25adb56704e697d0254577f1c7488da3fd16a2744128aa199"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/832.mp3",
      "sha256": "b95e0ac208b51b0835f8db87856a4492098a0df442c954e4c1895aa6bb7c93a6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/833.mp3",
      "sha256": "2a7b3cce74763c9d8b7dadc472397464b4a18d96368ae811059b9942d6b98133"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/834.mp3",
      "sha256": "10e7b6487590b8cb1bfa328c4f485913e3c47b1c9b676f5530425c2e73dabdff"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/835.mp3",
      "sha256": "093c9c35bc6c4675875d322070e8bfcaee7c05ffa93ba20a3f84f509617e6150"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/836.mp3",
      "sha256": "92b19dfd3f2a9211393c375e15fb93e1d7615241b6cab6120c615eb935bdaccf"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/837.mp3",
      "sha256": "4ab9f4a966a4ea674c022d6de25c5678ff32f16564e3d628e61c832f99d398eb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/838.mp3",
      "sha256": "1f89c326aa77b9c1dad793dd12d5c65dda0d8ec18133c84d2af23271054f675f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/839.mp3",
      "sha256": "e9f9106fba34d4e97daf10eb283710afedae8e282afcd40141bdbf1cac6d0c7b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/84.mp3",
      "sha256": "a4fd3ad420f31e71b2b995647ed6f6a5699734e6adf383f2d745e5da2fd1cf92"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/840.mp3",
      "sha256": "8678fd8036bf1d30fff30e1c19fab9fd1594b694d42b715873e19dc5413e552d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/841.mp3",
      "sha256": "0769e7deb5a732fa33830853e351040206068310e9d1ff86a63c7e5c7deee5ec"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/842.mp3",
      "sha256": "c1e1c563cbbd67e57f9748f62c57d589ca1298fb2b37055980243ed5f4f30c24"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/843.mp3",
      "sha256": "25701cc159af0d481635e3bed1f3d4abf46cc3b9008d44e361a5e78f02ffad6b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/844.mp3",
      "sha256": "d7d171cc73bde9707023ddce2a37170171bdf3c2f3243522dfa59bcdd6794915"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/845.mp3",
      "sha256": "4ceda1a1a7a2a3add2f157832ef7db7649ed825c5a5634f292ca259e4d992604"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/846.mp3",
      "sha256": "7eeaabfb03a740fccae8b1ae08e3f34d244f0bf5038fcbeb6c030f7b722608dd"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/847.mp3",
      "sha256": "7ee06b746e3a15c69300c0e636b2e7108ef276d4b3d04536e1aab56143edf3f7"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/848.mp3",
      "sha256": "6e633dbf1159500fa538692a0cff7af230d49b8ced54dceb9604d4f8da6626c8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/849.mp3",
      "sha256": "5751e5675d7e2bec0308cb00f89319feef96234df2ed7865ffc7c3fe0b52b8ee"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/85.mp3",
      "sha256": "de2c067663b99acde890e6dafd48ec8c2cf1a50508393ee00952ecec9651e538"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/850.mp3",
      "sha256": "1082ab5effec7b436a5bf5d6359891369803be47e7ff7fc80eb75778e731a849"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/851.mp3",
      "sha256": "04e37cc2ce087c6abaae3ba89f08889a91a51849acef1570d8b58a3321b7250d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/852.mp3",
      "sha256": "cf158c9567f5cde893266c25fe0acb39d9629dc47a043b11d9b5697384488f2c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/853.mp3",
      "sha256": "52cc8f9e40a270f0072ca3965f081be083304960ccf343460905be7932442374"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/854.mp3",
      "sha256": "afb25f02e9bc0a79922dde5f3b1860dd6c1cb59b8e81503255bb4461cd63c45d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/855.mp3",
      "sha256": "d715067f46a402f0d769668909fd60d83a8d7c43d46ef200422ddb4411102017"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/856.mp3",
      "sha256": "2c27a80292ca82942cd809b19fe414db2d40ddd2019e2492ef07f0a535b1049b"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/857.mp3",
      "sha256": "0769e7deb5a732fa33830853e351040206068310e9d1ff86a63c7e5c7deee5ec"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/858.mp3",
      "sha256": "7962068202a4da9b04d915bc7c27e8da94505a3728b80390855492830fb0c39a"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/859.mp3",
      "sha256": "8fbed2c81ed86fe39bc570249aacbd9e7889299a805a2c5765a2b0a08b14db46"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/86.mp3",
      "sha256": "f0ca3b8b42389f42c0a62505c51ae924b39115f71af9a5a90c34b2ab1fd47467"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/860.mp3",
      "sha256": "0f2f44c5ff6980e14138d592885f597245e521cfafa0677b55af0aa2214e1dd9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/861.mp3",
      "sha256": "7cb56a6977704dc943cab8bc90ea8562de6c53115ac782867d01d43e5293b5da"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/862.mp3",
      "sha256": "4192b7daad44407400b090853c9c72e41339f51597d999a945a82f6352d2f599"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/863.mp3",
      "sha256": "c8026dfc550f3a85a0f657baa83a69eb5d52d0e4d8f7b939f4ff4614f3c43f85"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/864.mp3",
      "sha256": "0326a7187e356c8c078295481fea0e0c4fac7ccfe684a1f042907005cf8f3096"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/865.mp3",
      "sha256": "a1c325f6f6690c2a081d94604bb7873d893473b5ed7a9b50617ddc677c61da62"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/866.mp3",
      "sha256": "736d6c3f4d778352929aaf330be5f79f730a7340477899ef552b2cb947847786"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/867.mp3",
      "sha256": "4ee37f54e4d3f1c042a9433eb3ebf5d8f5d2d726a26779f0d6f66892937814bb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/868.mp3",
      "sha256": "96542bf8059a7f55586701225ab541cc6b27d51b346f893c80810339c0519bff"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/869.mp3",
      "sha256": "10066524034a92bc5c3a454239627c4c86bfa0d466fc0deb9d64c5be8f918dce"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/87.mp3",
      "sha256": "ff6c9466485cc829ad253e3cadf5771da7a054a748bbba1c663f7c6acf971af5"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/870.mp3",
      "sha256": "142f12d2d18b6be034d854d0e0ef9e684280e26e987745f03e5cb34fbd46ca4d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/871.mp3",
      "sha256": "68ade13107c97da3494c2d67b176803747faea96e2f7ada262b075412a8fdd07"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/872.mp3",
      "sha256": "4eb6ffcb02b9134aaba30e121679eac9b69ed9dbb80002a198d06452716454dc"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/873.mp3",
      "sha256": "ed92d9f832ced39ceda38e1b9d26a26a7665f72e7df708e36d617770b2f8da3e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/874.mp3",
      "sha256": "7a985ce1998f8aea71b5a5156ddf2726b8a3341307ce157328b419d4909eabec"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/875.mp3",
      "sha256": "8413d76a996afaa7e35b72f9db61c41fd52ff429f5d3e92546040e4287f6606c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/876.mp3",
      "sha256": "a5b88f0598142b6f4095a48ac953e372dd48532f3ca91659a85a2d930e2ebdce"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/877.mp3",
      "sha256": "e46825e06b4326c3983c8c695cb6849a0cfd8957eb5a550c76477bc137f42a46"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/878.mp3",
      "sha256": "b7b2a72efe85a2298d2c1c6c6a7a01f820dcfb68e849f55f15b0ebf2901b18a6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/879.mp3",
      "sha256": "fc312e2e1d1a90b3e570f7c1e6071e172633ec019e3acb0d2cfdca8a7d22adcb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/88.mp3",
      "sha256": "5063550e52b0251a1a1c11cb4c45aa3aeeabe92feb30d8fde13d79baf7cb6f5f"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/880.mp3",
      "sha256": "760c345a027bac1010d9434ead5191155a1fcbc9442bcb2975d7cacb5891b2a1"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/881.mp3",
      "sha256": "144a0411087c753222455f88ae6bf94ef698559c38d1068b3f8daa66a67eb9e2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/882.mp3",
      "sha256": "7a66f8979e80616fac8e820735a88b497e0cdfc1ef1e4058f11ba37f6887adbb"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/883.mp3",
      "sha256": "4b2551166e4369bf794630f34c68a0b9cf2a3e5b8d8e781a84f32c4c0be74f09"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/884.mp3",
      "sha256": "ff7472aae0f100e9f665b96327fbfa4c9da63f13a4d031a7753d864bea35cf4d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/885.mp3",
      "sha256": "fc8dddccdc93022a5c6f4ce405b6f231b6cf2834add1cb94feb3fcc9452fadaf"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/886.mp3",
      "sha256": "77078721660f41c5e523a9e3ba1519bd32e7406538f803b8e94d2fb9e83a7d40"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/887.mp3",
      "sha256": "a9b67ae5ce2c4cf136955acf413c91287a1860eafa9eabb34726d92d910bf71e"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/888.mp3",
      "sha256": "f5fee96738d5cdb491e8af605984aeaf616017dd9888a6ce2baa2d3ebf91e1d8"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/89.mp3",
      "sha256": "0be512108a8ddf54fa1e59fa92d9759b7eb508a448a5a28c37b8b96ee98584c6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/90.mp3",
      "sha256": "de33f000e5f5f3992e7a689f32ec12ca205f743cf4e02f651965224d3a3af94c"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/91.mp3",
      "sha256": "cf6a4f8fbd1acb9dee6ed99334888c5015ba4d9217f5a8ab059c9232cb31d9ca"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/92.mp3",
      "sha256": "1b9a69f60d68921c54c821921ada1ab1c1db49755a40f019b323107721fb35a0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/93.mp3",
      "sha256": "d69b9532db034e71dda548ee504e4ca7011fd6eaf7c1838838fd823492256f19"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/94.mp3",
      "sha256": "f2d5ccd091e0bf78857ef3b84934be45eaaf16957e56b8c80fdf6c073c4be986"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/95.mp3",
      "sha256": "16eef01de190d81dc4bef578718828bad1867903c683db8c901edd4a30e92ae0"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/96.mp3",
      "sha256": "cf06a9994d1b6a501b6b12bb6f0adefe0d987b5646b74c10fe0db10601d090b9"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/97.mp3",
      "sha256": "8f0e231988f36b0d082049a9a4071569965e6d9e953bdc25e2f9d291b6c860f3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/98.mp3",
      "sha256": "39433255d723de12c76b4487d893f4d77d13732991c82f66f2a0def35e83f1d2"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/99.mp3",
      "sha256": "5ed1aab2d425b150a2a7ab931bd32fb2921e5fd717cc77bebd7ca18aa4f9f19d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/uk-apple.wav",
      "sha256": "98a29414bfb598a5ba79239c14dc965a316ae485dd5df4fde8931b5b2c608bf3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/uk-book.wav",
      "sha256": "f1b48c06312c32ba2012a26e32c85567cde6d401edb32205f875face04f0190d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/uk-classroom.wav",
      "sha256": "f1b48c06312c32ba2012a26e32c85567cde6d401edb32205f875face04f0190d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/uk-hello.wav",
      "sha256": "f1b48c06312c32ba2012a26e32c85567cde6d401edb32205f875face04f0190d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/uk-name.wav",
      "sha256": "f1b48c06312c32ba2012a26e32c85567cde6d401edb32205f875face04f0190d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/uk-school.wav",
      "sha256": "f1b48c06312c32ba2012a26e32c85567cde6d401edb32205f875face04f0190d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/uk-student.wav",
      "sha256": "f1b48c06312c32ba2012a26e32c85567cde6d401edb32205f875face04f0190d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/uk-teacher.wav",
      "sha256": "f1b48c06312c32ba2012a26e32c85567cde6d401edb32205f875face04f0190d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/catalog-v1/uk-welcome.wav",
      "sha256": "f1b48c06312c32ba2012a26e32c85567cde6d401edb32205f875face04f0190d"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/grade-7/class.wav",
      "sha256": "4c076a2547750b3e43252d6876fbe4fca10c04e3a97ba007600a36fe3ade51d6"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/grade-7/friend.wav",
      "sha256": "bc6b593aa59ac1ddf1390cd3ec12c851d1f0240713d8167d79c7e7b07110a923"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/grade-7/hello.wav",
      "sha256": "ee72e18b9c5251cc1a000ddb4772df7e636f76c50392326ac473b48b47a5fc10"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/grade-7/library.wav",
      "sha256": "bad1c4dfbc4e6c49f771d1f98855787453864303671c7c5ff825219ba0cec014"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/grade-7/name.wav",
      "sha256": "79ff552f290bed40b663566e437565a8057db965ebf164a19509e56e89963abc"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/grade-7/read.wav",
      "sha256": "dc3dc3ce6ebaacefbfffce536448c2b22807d2a2cf273cfb0b80279891b62ce3"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/grade-7/school.wav",
      "sha256": "f762102bac515897e767d6267855d877a132e73760bdcaff28e3002522e16062"
    },
    {
      "path": "backend/prisma/seed-assets/vocabulary/grade-7/teacher.wav",
      "sha256": "49cce1758306b4afd1567bc95027da386ac2c966923efa4ab3a07c3f0d75c21b"
    },
    {
      "path": "backend/prisma/seed-course-gen-prompts.ts",
      "sha256": "e31c7a52508854475dc17a9b48a7f7368495c5c7ccbd7b7a331ec8e2c855e0fb"
    },
    {
      "path": "backend/prisma/seed-data/vocabulary-catalog-v1.json",
      "sha256": "9ad60fdeebec1c50ceaaa78f916db88fa8e4d35fb7f43ccd98bc7e080d69963c"
    },
    {
      "path": "backend/prisma/seed-demo-three-role.ts",
      "sha256": "5804540c237456f582f9dbcb0f438993d91911a42e4e3143468138f0ca5da41a"
    },
    {
      "path": "backend/prisma/seed-vocabulary-admin-demo.ts",
      "sha256": "cc0a69056031f06bfad7081d3dfbba8d01c325d0654f46b23ebf0a53d0ce2084"
    },
    {
      "path": "backend/prisma/seed-vocabulary-catalog.ts",
      "sha256": "7405cdfa2ec7aab1e7dd44f63271f2bfcb512f47f5358cf153d529e2aed0a478"
    },
    {
      "path": "backend/prisma/seed-vocabulary-starter.ts",
      "sha256": "1b14accd4263b88151ddf859b3bee61e19b8e66deceea3c5b5fa1ffed6535826"
    },
    {
      "path": "backend/prisma/seed.ts",
      "sha256": "427d30e2a3e41c3bb393ba98a2d4bbbe368330ad5137e2af1afb89b1506a4e66"
    },
    {
      "path": "backend/prisma/tsconfig.json",
      "sha256": "730b482bc65cce7916bc50db58601578e3532b15f14f925f051c6d337a8d3b8b"
    },
    {
      "path": "backend/prisma/vocabulary-starter-content.ts",
      "sha256": "ceb155eb0435160cbfabb6278392ba94b78ee3f22261ab8bf384c483e41a8065"
    },
    {
      "path": "backend/src/ai-models/adapters/adapter-registry.module.ts",
      "sha256": "95707910af985f36edc13a4f6e5765cf02edf791862a428b936909b0671a3c6a"
    },
    {
      "path": "backend/src/ai-models/adapters/adapter-registry.ts",
      "sha256": "24c08d44c88181ccadf4cc3ca71e53566245c6c5aa5fc3babff9f21fcc824a17"
    },
    {
      "path": "backend/src/ai-models/adapters/base/openai-compatible.adapter.ts",
      "sha256": "5b79fb88fcec7d4f9358352fbf1a365817f3532296612a7003c4f80652c857de"
    },
    {
      "path": "backend/src/ai-models/adapters/classifiers/model-classifier.ts",
      "sha256": "584802c3803e2ac180d9719ac655eb4fcf954dcfe0675e855a2a93744345c019"
    },
    {
      "path": "backend/src/ai-models/adapters/provider-adapter.interface.ts",
      "sha256": "8721da064e2b1261ced74a3992c1886e54f4d1bde648dcf42facb91e85fd0aea"
    },
    {
      "path": "backend/src/ai-models/adapters/providers/alibaba.adapter.ts",
      "sha256": "a34ccfdc022c5a7010b7671e2efb9674b9945b9600c28ebe5facdd8eac9479d6"
    },
    {
      "path": "backend/src/ai-models/adapters/providers/anthropic.adapter.ts",
      "sha256": "eee58518c8d6da599f5cfb77c1b647e2f2f7e262ec9590e3f8976d68066ccefb"
    },
    {
      "path": "backend/src/ai-models/adapters/providers/custom.adapter.ts",
      "sha256": "44569584109b23c579a11b232a075189b1af99bb5f48abc3aeb8e97b8925662d"
    },
    {
      "path": "backend/src/ai-models/adapters/providers/deepseek.adapter.ts",
      "sha256": "7364930958f9007ef8d607ff31540eb5adccd4c2be61633eb79fdf53a3a07a19"
    },
    {
      "path": "backend/src/ai-models/adapters/providers/generic-openai-compatible.adapter.ts",
      "sha256": "8c3442386501ab30d727fd47e1244b477f1c7112aa7431b0df3020c5135cc64f"
    },
    {
      "path": "backend/src/ai-models/adapters/providers/google.adapter.ts",
      "sha256": "3e4715c7653d4d8c62e8af1883c51fbfb3c5f7dd2597c71f03aa307954fc04c3"
    },
    {
      "path": "backend/src/ai-models/adapters/providers/ollama.adapter.ts",
      "sha256": "3704ce11e7062cb9ec5c3e844e0e8e0fbb1eaa758fd4a3b5e271d5982d5d04c6"
    },
    {
      "path": "backend/src/ai-models/adapters/providers/openai.adapter.ts",
      "sha256": "02ded640504db7a4f7408876f5b8a896fd6c74ab76dad25e59871787d33e884a"
    },
    {
      "path": "backend/src/ai-models/adapters/providers/openrouter.adapter.ts",
      "sha256": "3ee2f6ce35161bc22b3ef978fc2d1f532e89067b10ab0b689358c7c0a7ba0e44"
    },
    {
      "path": "backend/src/ai-models/adapters/sorters/model-sorter.ts",
      "sha256": "9bf3a339a0d0b16e2fc39ca091bb22f8b2e83d5cdf2b5902c8616dbfc78c858b"
    },
    {
      "path": "backend/src/ai-models/ai-call-metrics.ts",
      "sha256": "5d072c8680bcf54d611059bcc303a7831d91262187cff232917198052a77c3af"
    },
    {
      "path": "backend/src/ai-models/ai-call-statistics.service.ts",
      "sha256": "daef9fc5dcf1c456f49d11f1b263eeea34b8dd4d578eda6dea6bacb6ae1f3a26"
    },
    {
      "path": "backend/src/ai-models/ai-models.controller.ts",
      "sha256": "07c16df4ef1469695545f8468eca76ca8af011d664a032d7800ba8550d62862e"
    },
    {
      "path": "backend/src/ai-models/ai-models.module.ts",
      "sha256": "a5ad9c4bfa59232657032808e84a2d6d9e747051a6f61e4b021eb5c1824f9992"
    },
    {
      "path": "backend/src/ai-models/ai-models.service.ts",
      "sha256": "edd4a2193204c9718a2722e65f56ed9518601e6ddce61a70af9198f8e51eeda4"
    },
    {
      "path": "backend/src/ai-models/coach-latency-retention.service.ts",
      "sha256": "f8a7ac2026e345f8cf983950dc75ef05ab6ce3baadf57efeda6eb05353f18e45"
    },
    {
      "path": "backend/src/ai-models/dto/create-ai-model.dto.ts",
      "sha256": "89c800984abc2da8da2c7377bda01440c98de3dd5b1c28eb9e901f821e291c15"
    },
    {
      "path": "backend/src/ai-models/journey-latency.ts",
      "sha256": "f5b3a4fc2ef55844beecc1b78c7dc46a1394f468ac274fdb8099d97cfd246a63"
    },
    {
      "path": "backend/src/ai/ai-router.service.ts",
      "sha256": "0ccecf3bae1cd987935d02fe39ea1c013a0735b7b8fcbc25969ea9e6692a2e85"
    },
    {
      "path": "backend/src/ai/ai.module.ts",
      "sha256": "9b995721ab1e5a5bb78d2973510ab391c765bc76401b4fc5e348016396c2bc73"
    },
    {
      "path": "backend/src/ai/student-model-selection.ts",
      "sha256": "c839a5ab0a001116e71f0cb7802a0aca3eb1c4b374350c69b1f0d94932bdb957"
    },
    {
      "path": "backend/src/app.controller.ts",
      "sha256": "9330e0337abcf285d978ed77f7dac085eed525436b6e289da3f79a3f26f7e75a"
    },
    {
      "path": "backend/src/app.module.ts",
      "sha256": "3849f64c9bf8a25c40a55ebe5feb90c97515f074d80e678ef95b9d6bca41fdd1"
    },
    {
      "path": "backend/src/auth/auth-errors.ts",
      "sha256": "6bf12ed72b2c48adeb34ba55563f4e5fadba3546288926d849a04a712a93a6af"
    },
    {
      "path": "backend/src/auth/auth.controller.ts",
      "sha256": "94fc4ccd9318760713a3a7665646d00722eaebe121d12c52c01b070be598d130"
    },
    {
      "path": "backend/src/auth/auth.module.ts",
      "sha256": "348f4caed4fca49442f659840c77b6b40eefab4cdd02c73a617e83e26a9759ba"
    },
    {
      "path": "backend/src/auth/auth.service.ts",
      "sha256": "93bac53ede0485dae7bc769e86a3d8b2a7b62e6eff23fc8fb359377808fc9d3f"
    },
    {
      "path": "backend/src/auth/decorators/active-role.decorator.ts",
      "sha256": "329a82d7e850fe8ce83937f219089cc3422da97f5c71b24a6fbb7d17ee96de45"
    },
    {
      "path": "backend/src/auth/decorators/permission.decorator.ts",
      "sha256": "e6346549d96270ac44905fbfeeeb3453dffd73596689d31e01e31c094390eb8c"
    },
    {
      "path": "backend/src/auth/decorators/public.decorator.ts",
      "sha256": "e4990172ab1e7e8cd49eb16ec9c31641f1acce5eef9f355077c7d42713d71767"
    },
    {
      "path": "backend/src/auth/dto/active-role.dto.ts",
      "sha256": "cd8f76619cfcc423fdda025a92db83ae1daba11f80ae0c9493d0c42a4f8e56a1"
    },
    {
      "path": "backend/src/auth/dto/change-password.dto.ts",
      "sha256": "39369baf82d4161827e12f81718f5ce17f5caab87cd3e890d396d1590003f5ec"
    },
    {
      "path": "backend/src/auth/dto/login.dto.ts",
      "sha256": "0d06cf854eb4b84990337c9cf480d441a14ba8268581c8e502a9281a3dcb420e"
    },
    {
      "path": "backend/src/auth/dto/refresh.dto.ts",
      "sha256": "b95dd9d858f5f7c57dc06ee8c21ce883f3083e8ff49f457dbfcf9b0c1db6c55d"
    },
    {
      "path": "backend/src/auth/dto/register.dto.ts",
      "sha256": "72ee8e1e3cb5a0b39560616b71bf888acbccf7c53be88f166d49a99b039038d2"
    },
    {
      "path": "backend/src/auth/enums/log-status.enum.ts",
      "sha256": "d0b161856b7a28791ec27475c799c96d274a1e43906f97e2618efaea9c19c905"
    },
    {
      "path": "backend/src/auth/guards/active-role.guard.ts",
      "sha256": "f9ab9e34098340ef3bf2bc9c1f5d5cdc1bb275e9c42870029a04ff17ca8a26d9"
    },
    {
      "path": "backend/src/auth/guards/jwt-auth.guard.ts",
      "sha256": "7da9479629040684ffc3a5e5c98914bea0a355dc4d6e875f8feaa92437c564fa"
    },
    {
      "path": "backend/src/auth/guards/permission.guard.ts",
      "sha256": "ae22fe1bf855822a48dd8a4d7e42573b2fc3b0a9a1d1b7b31505e95ef85c1e94"
    },
    {
      "path": "backend/src/auth/strategies/jwt.strategy.ts",
      "sha256": "79de36704dc5effa0141409993563b207867ce27d0d278e37c597e6c0cfcbd55"
    },
    {
      "path": "backend/src/blockify/blockify.module.ts",
      "sha256": "75b298699d2da39adba63c2841835766769738cfc91820a9707c9e8d472c4736"
    },
    {
      "path": "backend/src/blockify/blockify.service.ts",
      "sha256": "2beba527ce889bcef40d03a14ccb6de8bcc6a40f258fec4447608e4571b78081"
    },
    {
      "path": "backend/src/blockify/blockify.types.ts",
      "sha256": "e4f1ad911bd4459d78ed4c00e747feff9abed6d7e513ff28859a827eda02a2bf"
    },
    {
      "path": "backend/src/classes/classes.controller.ts",
      "sha256": "188c43600af95034d113237cb33a74ad1862d2d48c83614e66436b99940a4959"
    },
    {
      "path": "backend/src/classes/classes.module.ts",
      "sha256": "e537bf1d3980a270b1ccdd62089c6e4b4167d1db1b0fbde146a450452b617bf6"
    },
    {
      "path": "backend/src/classes/classes.service.ts",
      "sha256": "3641f519cd674f879902499d7e9b88d18f56c4e55f73a6c0a6c7c9c144c2107d"
    },
    {
      "path": "backend/src/classes/dto/class.dto.ts",
      "sha256": "76405a77509ad067647c0b2fe1d0b7e4b2d7d2ca1c7cf5b3a12f9040544bcd07"
    },
    {
      "path": "backend/src/common/answer-normalization.ts",
      "sha256": "866e35ceaed6617459bb800e60dfea2059cd7792f1842c83d7c12162e2b5b8d6"
    },
    {
      "path": "backend/src/common/common.module.ts",
      "sha256": "b90a19e6877e91d4c5e9b6712b9cd1584fba10ed97e1f2e0138a05b9314ad3e0"
    },
    {
      "path": "backend/src/common/crypto.util.ts",
      "sha256": "2f7cac201e33adf08590cb0e60405e17e31e3893eb427158c168052ffa9d67e8"
    },
    {
      "path": "backend/src/common/filters/http-exception.filter.ts",
      "sha256": "644479f36c13fe3f4724e3d383b0962e6518e7c27f0ba5e974353b459a36316e"
    },
    {
      "path": "backend/src/common/interceptors/transform.interceptor.ts",
      "sha256": "f4fa8405293c6c68ad336dde1e1bb68ffc16bdd7a1bb302779e03a9ec40ee850"
    },
    {
      "path": "backend/src/common/learning-core-http.ts",
      "sha256": "b685f860d8cd716e891a57798401c3f21aa46bfe98f0999536d01290f4624f36"
    },
    {
      "path": "backend/src/common/middleware/logger.middleware.ts",
      "sha256": "6b7c21f8fd9e8075505b54abad8ca1a8bbf6b4a1734478db51a02af9c6532d87"
    },
    {
      "path": "backend/src/common/proxy-fetch.ts",
      "sha256": "9ba6591007a8a9907d5cb5b3a15d9b438c0abfeeb41e17a875a21c49231a7c6b"
    },
    {
      "path": "backend/src/course-gen-prompts/course-gen-prompts.controller.ts",
      "sha256": "cf81c8268f4c843902f9bac4244e4796108a44eb36220ecd3b8f9378a6052d04"
    },
    {
      "path": "backend/src/course-gen-prompts/course-gen-prompts.module.ts",
      "sha256": "a9cb8003923316d531e15421b5f5918b66923a48c8ecac0e1401a62fdebe5cdf"
    },
    {
      "path": "backend/src/course-gen-prompts/course-gen-prompts.service.ts",
      "sha256": "689ab07df84825546a932cca5bd356f399f684e151566f48965aa6157c9eb1dc"
    },
    {
      "path": "backend/src/course-gen-prompts/dto/course-gen-prompt.dto.ts",
      "sha256": "d46a8b65d6e42e3488d814a04c2460d83ba6d373a8f788ea00233a432bae14e8"
    },
    {
      "path": "backend/src/courses-admin/chat-textbook-knowledge-point-candidate-generator.ts",
      "sha256": "67050fbb0cf7671b612c7d8c45717b50f80f318124520acf566228193899a669"
    },
    {
      "path": "backend/src/courses-admin/course-content-binding.service.ts",
      "sha256": "bd962af0e24e08c0c41fc26ff7422a8e60ba990b041a3cd6db108f365b647cbd"
    },
    {
      "path": "backend/src/courses-admin/course-generation-ai.service.ts",
      "sha256": "cc26a1870ffbbfcdd131988cd01236dac8e853d5b99505a8e1b8f4e56b1f5e01"
    },
    {
      "path": "backend/src/courses-admin/courses-admin-learning-round-owner.nest-module.ts",
      "sha256": "a7778a1ccfc0cd8f08221b3018976d50112f5c09fda7a5d955535f59036931c1"
    },
    {
      "path": "backend/src/courses-admin/courses-admin.controller.ts",
      "sha256": "eb4b54fa4b29738982a62a725bc491959db28177eda6a9c3513da867f2abe348"
    },
    {
      "path": "backend/src/courses-admin/courses-admin.module.ts",
      "sha256": "7f05949cb33f7c4e48cc242add6b0e79799ff975e494ed423548a7e66b95dd4e"
    },
    {
      "path": "backend/src/courses-admin/courses-admin.service.ts",
      "sha256": "55609aedbaa19428b921b05edd43fdb0164a54b1fc85c72aca5b2a80d518fdd2"
    },
    {
      "path": "backend/src/courses-admin/courses-admin.service.ts.stable",
      "sha256": "324709ce7575d7d1fbf0ab87dec7f3c1e28c4a3ce4b6cebe1f909ff782711437"
    },
    {
      "path": "backend/src/courses-admin/curriculum-question-bank-import.service.ts",
      "sha256": "9a184a1da5bb89314f7206ab19fc4a4c020a0780e08502c3339c3de82098cbb4"
    },
    {
      "path": "backend/src/courses-admin/dto/course.dto.ts",
      "sha256": "def58716d257e2c30db1075ef6b0bf20f78b1192bf45474dba80ce8191f2ad45"
    },
    {
      "path": "backend/src/courses-admin/grade3-math-course-bootstrap.service.ts",
      "sha256": "5b4a31e656d520ccf34abc78c52374cae091de8f7ec61b2fbc052a337ce8c88a"
    },
    {
      "path": "backend/src/courses-admin/grade3-math-upper-content-policy.ts",
      "sha256": "125426099aa81881ed86e7ad169eed222cf90011182c3147ef77539930a58ed2"
    },
    {
      "path": "backend/src/courses-admin/grade8-math-course-bootstrap.service.ts",
      "sha256": "e133fe53b98db77d60d088ee22fc4ea8d60c096be7429fa0701a05f0134dda09"
    },
    {
      "path": "backend/src/courses-admin/grade8-math-course-bootstrap.ts",
      "sha256": "cc666354fa2ac814e706473746d9316e9999c5fdded35cc05fdacabd52edd017"
    },
    {
      "path": "backend/src/courses-admin/grade8-math-legacy-rag-course-bootstrap.ts",
      "sha256": "40298600568672dc0414b10a0c5d098cac70bd2b00d391e14052d13fe7a0f2d0"
    },
    {
      "path": "backend/src/courses-admin/learning-round-goal-catalog.ts",
      "sha256": "a0bcd3f77faf979c0a99706a4eb32235f63122fcf3bc2a7f56fba9b3eeed2897"
    },
    {
      "path": "backend/src/courses-admin/lesson-fixed-question-bank.service.ts",
      "sha256": "cfb9bf931a19519aa4b3fefcc8b66ee84caf1c472dc9401c0ee6368513e2948c"
    },
    {
      "path": "backend/src/courses-admin/prisma-versioned-lesson-knowledge-point-candidate-evidence-reader.ts",
      "sha256": "1b66e11764398bb5bb1bdfc5a42dd51baeeae7da513a71ba223dc34017e4c7c8"
    },
    {
      "path": "backend/src/courses-admin/reviewed-lesson-knowledge-point-catalog.ts",
      "sha256": "47e306fdd1c110ea2306541311f1dcda4f9686a8bc41e2307532e52be6e77d00"
    },
    {
      "path": "backend/src/courses-admin/staged-textbook-course-bootstrap.ts",
      "sha256": "644075e01c70ae48c5452cf06e08d696ab729e50a91b5d08d96341425226413a"
    },
    {
      "path": "backend/src/courses-admin/staged-textbook-knowledge-base-isolation.ts",
      "sha256": "99153e87396adf6cd12ff57c5a020b011ac35c8fb69904c1719b3b2c10f867aa"
    },
    {
      "path": "backend/src/courses-admin/textbook-knowledge-point-candidate-supply.ts",
      "sha256": "dff3ab6dd5a2441863e8cb6649453ce442fdc07ccb5d8322c2eb7295d548df3d"
    },
    {
      "path": "backend/src/courses-admin/textbook-knowledge-review.controller.ts",
      "sha256": "146f5caef2d527e9f4341959d0862b1f0078d3a1f630b3aa9faca8afc40fb196"
    },
    {
      "path": "backend/src/courses-admin/textbook-knowledge-review.service.ts",
      "sha256": "f9727cb938789a5ecc4f0aca59781496f961c60d7e1f73d0e995a3e5bb95f639"
    },
    {
      "path": "backend/src/courses-admin/textbook-structure-candidate-storage.ts",
      "sha256": "b747f50a561e1af4a50ede4d8ca01792d33ab40e251c662a59398b20ec24f074"
    },
    {
      "path": "backend/src/courses-admin/textbook-structured-content.ts",
      "sha256": "d9f3a4701b39cc88da210337120a6341cd3c1f5095c6d659dfff208c2d2d2940"
    },
    {
      "path": "backend/src/courses-admin/verified-textbook-course-bootstrap.service.ts",
      "sha256": "2e3c5d9da42cdedf37acdc74b4e95c75d6345d72b87b62a08b1bf07c472c9e79"
    },
    {
      "path": "backend/src/database/database.module.ts",
      "sha256": "d0834c562bf5836f994bc9a4cdf6b8cbab58d3ed42c51547697a311a32164d2d"
    },
    {
      "path": "backend/src/document-parser/document-parser.module.ts",
      "sha256": "4f950933c50e951ba76b8d1e00b42f20b6c3c53af6cf61342c684593ba4c3318"
    },
    {
      "path": "backend/src/document-parser/document-parser.service.ts",
      "sha256": "3f634685970a0f0aec1379c6f5568f98d53ded387446a070613cbb7007fdad9e"
    },
    {
      "path": "backend/src/family-learning/dto/reply-legacy-support-reminder.dto.ts",
      "sha256": "2420fe499016eca45aac39881461755c4dc2c2843abf15399d5bcbe4901d1484"
    },
    {
      "path": "backend/src/family-learning/family-learning.controller.ts",
      "sha256": "97647c1ce3330ba196b4586735d9d6bdfc2e4ce2746c7262e3aa0b1300bfa67f"
    },
    {
      "path": "backend/src/family-learning/family-learning.module.ts",
      "sha256": "29e9f45b7b0609313bd250ffe1d8a075040ee1b79fa51c11942bda99a4c81b35"
    },
    {
      "path": "backend/src/grades/dto/create-grade.dto.ts",
      "sha256": "8d69b4279305a4ae8e738f9963d188c9232f5ada6a4ab11005166232725e83fe"
    },
    {
      "path": "backend/src/grades/grades.controller.ts",
      "sha256": "e91601a58785a67cc0612899dbeaa70db0100a09efef2adca66f50d540cc1ec4"
    },
    {
      "path": "backend/src/grades/grades.module.ts",
      "sha256": "71757fb71b27003d4f26268ca7669c88ea5de4ea73e5b6215f758a286bfd1b93"
    },
    {
      "path": "backend/src/grades/grades.service.ts",
      "sha256": "dd40321090a5f9cf018fbf77751dfe58da0a614df1264f0c9e2910b238b92ea6"
    },
    {
      "path": "backend/src/guardian-guidance/adapters/prisma/prisma-guardian-guidance-cache.ts",
      "sha256": "e8c5b59164314c9d41eeaaf14bc83375218d7b53cb0e8372536a167c3b850abd"
    },
    {
      "path": "backend/src/guardian-guidance/guardian-guidance.nest-module.ts",
      "sha256": "968bffb70efaee1ba9d0e3599d707acb883613dcbf39267194b989f74475bafb"
    },
    {
      "path": "backend/src/guardian-guidance/implementation/guardian-guidance-cache.ts",
      "sha256": "878064f4936ed337d4b989fe56ea6d4ffab62d5c9cb96dd5387a777ccf5563e8"
    },
    {
      "path": "backend/src/guardian-guidance/implementation/guardian-guidance-handler.ts",
      "sha256": "5d777371d8f7b6d742ecc50a16ef1135ab68d3ab87e9f11266d3110f0b98bc9f"
    },
    {
      "path": "backend/src/guardian-guidance/public/v1/guardian-guidance.interface.ts",
      "sha256": "c017455c2521add17b79565bf9fdeb7147a378066436ee3222dc25a6662269a0"
    },
    {
      "path": "backend/src/guardian-guidance/public/v1/index.ts",
      "sha256": "0e3fba3d43786906e8ca45b18ff4236045f809c0b9b01a82b7bb954d4d209784"
    },
    {
      "path": "backend/src/home-coach/home-coach.controller.ts",
      "sha256": "e35977ccd59b1de2ae63208e40a7e56b801ba9ba15a72391f26a1e009acfdc21"
    },
    {
      "path": "backend/src/home-coach/home-coach.dto.ts",
      "sha256": "0aa6ece4207081cd189cf9ebe365cb22cd5344fa497d181ca02d0e4fa17a2f5f"
    },
    {
      "path": "backend/src/home-coach/home-coach.module.ts",
      "sha256": "a76ab52de3cc2566a4325af4e35dc330f074e332659c96b0e399b9ee13a2fd65"
    },
    {
      "path": "backend/src/home-coach/home-coach.service.ts",
      "sha256": "346982263db9eec8de45509003fed4d99258af5d27b1095d0a3ae31d3e75a557"
    },
    {
      "path": "backend/src/identity-self-account/identity-self-account.nest-module.ts",
      "sha256": "5d80459edb7c7eea743dee09efa97f1a4a17ac8d30fbbd094f84a36dce53d2c6"
    },
    {
      "path": "backend/src/identity-self-account/identity-self-account.service.ts",
      "sha256": "830c5179e56cfea656e19c0049db22cfbeeb456adf177f096111bf2d78d7b519"
    },
    {
      "path": "backend/src/identity-self-account/identity-self-account.ts",
      "sha256": "66a50f20bddd8f2fede9dc6b91c4e2c46121c9fe194b8c4fae3fd931e38c2e96"
    },
    {
      "path": "backend/src/identity-self-account/legacy-student-profile-compatibility.ts",
      "sha256": "f60acf90e07590a74227d8f51f077eca1e9deab60772b6da91e6e71ca5a811e8"
    },
    {
      "path": "backend/src/kb-instructions/dto/kb-instruction.dto.ts",
      "sha256": "c3cb79ed3e6225cc4fdd2b37c2b7258fef577b94079beb7fb1618c96e2d14f0e"
    },
    {
      "path": "backend/src/kb-instructions/kb-instructions.controller.ts",
      "sha256": "3ed9257c650cb0d97f1d1e2669aa365348b345bd6499fa9d36392672b2a94d1a"
    },
    {
      "path": "backend/src/kb-instructions/kb-instructions.module.ts",
      "sha256": "c573f2af337ec6803263c682d40e1e2afdafa5141a9549e84523cb9ba26a32c6"
    },
    {
      "path": "backend/src/kb-instructions/kb-instructions.service.ts",
      "sha256": "6ff8c523049eb5fdaef419232c4d1b3eb3e20653a5e4a74bbd3ef369568bc2fc"
    },
    {
      "path": "backend/src/knowledge-admin/benchmark-feedback-evidence.ts",
      "sha256": "99f02edc21872edc0086801f9b6ee2c3c5a33dcbf7ff1520c91a8f6511d70f4a"
    },
    {
      "path": "backend/src/knowledge-admin/curriculum-source-bundle.service.ts",
      "sha256": "3893917a06db18e8f5bc1232ac46b956ecddf20a4eabe15be8f93e689857cbdd"
    },
    {
      "path": "backend/src/knowledge-admin/document-import.service.ts",
      "sha256": "a722aae23c8dc17a0bbd8ec7c1d4c6ebf9de07cca1df8bd7a5737baf05ce8900"
    },
    {
      "path": "backend/src/knowledge-admin/document-version-artifact-compiler.ts",
      "sha256": "f627f06672329f8f17982eeda9f18f2992f3ab6125ae99a2af5771d4abd4b710"
    },
    {
      "path": "backend/src/knowledge-admin/document-version-backfill-applier.ts",
      "sha256": "81a56767aacf03194f3ff3f922663f029bc20ae361d67b10205bff43bbac3e94"
    },
    {
      "path": "backend/src/knowledge-admin/document-version-cursor.ts",
      "sha256": "4ca12edd8d35c77a32653ffee5775652e18b4ebc9368c29571fd2ec22485b292"
    },
    {
      "path": "backend/src/knowledge-admin/document-version-pilot.service.ts",
      "sha256": "118ccb18a021acdd31b7283df889bf013fa9f22cfe927a263d85232ce58d6671"
    },
    {
      "path": "backend/src/knowledge-admin/document-version-quality-review.service.ts",
      "sha256": "e755141d7c182dc47b19e2915aef7f468b0c805462c341c412727ac8d962e7ed"
    },
    {
      "path": "backend/src/knowledge-admin/document-version-reader.service.ts",
      "sha256": "d35b6e4f18edff7547b6b741f2f4781ff1e75d742477947cbe0b7212dfad2444"
    },
    {
      "path": "backend/src/knowledge-admin/document-version-write-cutover.service.ts",
      "sha256": "88b66e1d865e4b63f33502c907c6d69a80b5ac3be2d76727c7f8e4a7b2596012"
    },
    {
      "path": "backend/src/knowledge-admin/document-versioning.ports.ts",
      "sha256": "a15df36e621d4f243651c09e7c31955dff374d0f3e2ab5db48863a9385d94bf8"
    },
    {
      "path": "backend/src/knowledge-admin/document-versioning.service.ts",
      "sha256": "70e99d0048f824a20a5487a66c8ce2806ea4245f594fb7fe2f9bb10b18232af0"
    },
    {
      "path": "backend/src/knowledge-admin/dto/document-version.dto.ts",
      "sha256": "1edd9c8be581fa3820a9a93beee693d01aa4b8485fc589d0baf6958eafe618b4"
    },
    {
      "path": "backend/src/knowledge-admin/dto/knowledge-admin.dto.ts",
      "sha256": "dd176602ff21abb66e35313bebf76b5be8f35ec5e7078fbab357a87d6721ec1c"
    },
    {
      "path": "backend/src/knowledge-admin/dto/tutor-feedback-review.dto.ts",
      "sha256": "ba927f98ee4ba1c2943cd46623bb89241e1dc41387a620263dc5f8e36bdc24d5"
    },
    {
      "path": "backend/src/knowledge-admin/grade3-math-upper-production-import.ts",
      "sha256": "14dff3bf0d76985b150a601edadffc918798894d821319aafa8eaea1b56db4c7"
    },
    {
      "path": "backend/src/knowledge-admin/knowledge-admin.controller.ts",
      "sha256": "b330ddc16d7beb7bb70b759f1468d405722cbbbae5c98b4daf6f66fccd48c366"
    },
    {
      "path": "backend/src/knowledge-admin/knowledge-admin.module.ts",
      "sha256": "efadfaccf30a1b6ffd829e51618eef7b2818871aa4a47f39dc49ca089d5eb37e"
    },
    {
      "path": "backend/src/knowledge-admin/knowledge-admin.service.ts",
      "sha256": "c59105d8196b03040b497ff9966dd2af610c1ebbea6fba3a43f02ee23e99a10c"
    },
    {
      "path": "backend/src/knowledge-admin/knowledge-document-processing.service.ts",
      "sha256": "2c96c77ca70313ad3eaa975646ed65773d72b9fce1116342a1ca22ec612e1e84"
    },
    {
      "path": "backend/src/knowledge-admin/local-document-version-source-storage.ts",
      "sha256": "0175e79392e70eb3225ef1dac8433d43be63b7dd557cd41866951649b5676dbf"
    },
    {
      "path": "backend/src/knowledge-admin/rag-rebuild-operator.controller.ts",
      "sha256": "bbae5c1b8e022d037a0cee597548ecd72862a16a9b5b217dca5478d25ffb789f"
    },
    {
      "path": "backend/src/knowledge-admin/rag-rebuild-operator.service.ts",
      "sha256": "6b2631a146daa8622c224764d351c89be7d54e28daf39d5dc031afc821ce7877"
    },
    {
      "path": "backend/src/knowledge-admin/staged-textbook-markdown-catalog.ts",
      "sha256": "91116f6eaf44026f0258f6dd2b66bbdb3bb787d07adea7b9fb3b3038097c3d90"
    },
    {
      "path": "backend/src/knowledge-admin/verified-textbook-import.cli.ts",
      "sha256": "c80c580d74bed6cc2524a4c7559a43be3fb92ea664b4ce962ac9e914ae3c7c6f"
    },
    {
      "path": "backend/src/knowledge-admin/verified-textbook-import.service.ts",
      "sha256": "da199733b1c809f13982a2f78f35c8055b6d7d87f9981b41bf705839a5e42d68"
    },
    {
      "path": "backend/src/learning-core/access/adapters/in-memory/in-memory-class-review-automation-eligibility-source.ts",
      "sha256": "8698cc8c6db2daff626433e0a32bff3323dcdd725c0e42c57a134259d099e978"
    },
    {
      "path": "backend/src/learning-core/access/adapters/in-memory/in-memory-learning-access-audit.ts",
      "sha256": "2eebc2d47b903c6e5dfb7718091ac71961accff669c08ff7575d1adefdcf5d9c"
    },
    {
      "path": "backend/src/learning-core/access/adapters/in-memory/in-memory-learning-access-relations.ts",
      "sha256": "49c8c3ac47e9e28f1ccd7076821b1d929d33e106325105d361505258af8df99e"
    },
    {
      "path": "backend/src/learning-core/access/adapters/in-memory/in-memory-teacher-paper-batch-permit-store.ts",
      "sha256": "4c7e0990c34d6ff139b13eee3ed9898e5be9e1cb3bcf723414c6111d226680e0"
    },
    {
      "path": "backend/src/learning-core/access/adapters/prisma/prisma-class-review-automation-eligibility-source.ts",
      "sha256": "b5969f958c823a8d92cac826dcd2fbf8b70d695cdc83088482228008f9117a08"
    },
    {
      "path": "backend/src/learning-core/access/adapters/prisma/prisma-guardian-relation-changes.ts",
      "sha256": "39af0a80fb3c10fcf2b962e1d4e38dc0f1502c0d61069c9ad23d5ba994c95c0e"
    },
    {
      "path": "backend/src/learning-core/access/adapters/prisma/prisma-learning-access-audit.ts",
      "sha256": "8a261796f4efc21ac71debb8e0a7ceb475787c56cd4d176970a33fe255ba1a93"
    },
    {
      "path": "backend/src/learning-core/access/adapters/prisma/prisma-learning-access-relations.ts",
      "sha256": "a07552d2ee8853932504bf0583087c75569a19053498b0ff8e5218b251cc29ce"
    },
    {
      "path": "backend/src/learning-core/access/adapters/prisma/prisma-system-teaching-review-roster-eligibility.ts",
      "sha256": "69ba16a8eee187152fc07e867003759e2bb5b9734d27b19a8c45bd66a203cab4"
    },
    {
      "path": "backend/src/learning-core/access/adapters/prisma/prisma-teacher-paper-batch-permit-store.ts",
      "sha256": "63d4b747792c9c2494a1952ebdff5bcd15b0a41dd7b99dd68e7b7cfe856ca534"
    },
    {
      "path": "backend/src/learning-core/access/implementation/class-review-automation-eligibility-source.ts",
      "sha256": "1ca150a6d137869d37ca305ec542ea9eb1bb40b802a011f6633e91f3566c5085"
    },
    {
      "path": "backend/src/learning-core/access/implementation/guardian-relation-changes.ts",
      "sha256": "fc9f29f9fd30d53e012e2565b2c2b1361ffd4f04f2eddc7593957afbac833c23"
    },
    {
      "path": "backend/src/learning-core/access/implementation/guardian-relation-fingerprint.ts",
      "sha256": "c919c8d8bc6aba08509941d2f1c84dc41c542e3a5e5c62c5ab9a987f54470da3"
    },
    {
      "path": "backend/src/learning-core/access/implementation/guardian-relation-state-machine.ts",
      "sha256": "c8e93ab1db74da98b163f4b4ab0444dc17f7537888c47e029238f9def9eba51b"
    },
    {
      "path": "backend/src/learning-core/access/implementation/learning-access-audit.ts",
      "sha256": "dc20a76b8d992b163689fb2fe1a2871650229021d39f27667f55042c9bf49091"
    },
    {
      "path": "backend/src/learning-core/access/implementation/learning-access-handler.ts",
      "sha256": "a80f211f270ef1217c19432291e8746229240766f74b39d5fd886cc5fb07b075"
    },
    {
      "path": "backend/src/learning-core/access/implementation/learning-access-relations.ts",
      "sha256": "493ea3e255954231d3b27466c75ff4dae2ead5c0d4ffccaf8a0cc2add65eeabb"
    },
    {
      "path": "backend/src/learning-core/access/implementation/system-teaching-review-roster-eligibility.ts",
      "sha256": "6a3b77849b93b6f9a8721e783af1ecc05c150d805952cbed70a1ee0548a64fb6"
    },
    {
      "path": "backend/src/learning-core/access/implementation/teacher-paper-batch-permit-credential.ts",
      "sha256": "c1088dbe0188c052c43f0b9eeafd76e139e8147c2532b8f7b820b900b0abe31e"
    },
    {
      "path": "backend/src/learning-core/access/implementation/teacher-paper-batch-permit-owner.ts",
      "sha256": "4d797d667a9291aa39c81405c17fbb8894bbaf5fa6c46a0665d6cfdce1485f48"
    },
    {
      "path": "backend/src/learning-core/access/implementation/teacher-paper-batch-permit-state.ts",
      "sha256": "d663eda9de6518ac401f2522fd6bcd9e2f79aa17bdde223a8ce33825a6633c38"
    },
    {
      "path": "backend/src/learning-core/access/implementation/teacher-paper-batch-permit-store.ts",
      "sha256": "1181826cdb5b29b0939b582f32a751b340394925370fc90f74d4c7a0e7a3ddf3"
    },
    {
      "path": "backend/src/learning-core/access/implementation/teaching-review-roster-source.ts",
      "sha256": "0c1bf7ffb0c38be5cf99fb9ee4322bb773680cf496ed79a0f17ad39505f52b0a"
    },
    {
      "path": "backend/src/learning-core/access/learning-access.nest-module.ts",
      "sha256": "8276aa5d363927bea0e72fce0f697a205cd6a45ca11ce49da5118c8fa61fe717"
    },
    {
      "path": "backend/src/learning-core/access/public/v1/errors.ts",
      "sha256": "de83b7effeaf22d2e5a718c53b9bb4a88d1958b6c1bf12589bccb09b4ad98553"
    },
    {
      "path": "backend/src/learning-core/access/public/v1/index.ts",
      "sha256": "237f5bc8a57d675083515136d5d3d1563273f39ee91054ae99e0e7a697813c0a"
    },
    {
      "path": "backend/src/learning-core/access/public/v1/learning-access.interface.ts",
      "sha256": "80b871077141f24e0db52a03f6cef0547c0f89c46563ae359461ceed9c7599b4"
    },
    {
      "path": "backend/src/learning-core/access/public/v1/tokens.ts",
      "sha256": "bc7f44620d83436f07c927c3f03c68ed0856c9e3c6b1bbce8e357275c883df17"
    },
    {
      "path": "backend/src/learning-core/adapters/ai-gateway/chat-gateway-routing.ts",
      "sha256": "2bd2d5f4f6eed13e76e5c4639eb9fa0eea8f01110b65d519ea8e66b1c554a35a"
    },
    {
      "path": "backend/src/learning-core/adapters/ai-gateway/gateway-runtime-config.ts",
      "sha256": "2c5b67eafa8d001058862ec117362da47ed9c657b73e10e1ad09cc3ce9b23a0a"
    },
    {
      "path": "backend/src/learning-core/adapters/ai-gateway/http-chat-completion.adapter.ts",
      "sha256": "5676994118f81286cef1bd65602ae4d1b861b195afa350c4970fc20ffce79886"
    },
    {
      "path": "backend/src/learning-core/adapters/ai-gateway/http-embedding.adapter.ts",
      "sha256": "be71044edfced76b62c9b5cd77efa2488d4acb00d9453263e976eb2f136735ac"
    },
    {
      "path": "backend/src/learning-core/adapters/ai-gateway/http-speech-synthesis.adapter.ts",
      "sha256": "b24d8f69683a956088fd8e295f0445dc393c879a1f9674178a61cd21c750fd16"
    },
    {
      "path": "backend/src/learning-core/adapters/ai-gateway/http-voice-transcription.adapter.ts",
      "sha256": "ab8049530c53c73102bac775a54f4aca61a1a9653e6e7e98d04e207263a08790"
    },
    {
      "path": "backend/src/learning-core/adapters/http/paper-assessment-candidate-review.dto.ts",
      "sha256": "912cf9f6fc45a99e399033d321d61c6ccaa350bbbbc5c9844eb1b80333e16991"
    },
    {
      "path": "backend/src/learning-core/adapters/http/paper-assessment-confirm.dto.ts",
      "sha256": "08a9ba1591a860388d7552a2d65f1ddce47facf2ce4736d921b68f6c1ec966dd"
    },
    {
      "path": "backend/src/learning-core/adapters/http/paper-assessment-reviewed-selection.dto.ts",
      "sha256": "3f6448aa6f1c78a633a4f94441cf0e94cc564f7d36fd41cae06a592d7220fef6"
    },
    {
      "path": "backend/src/learning-core/adapters/http/paper-assessment-upload.ts",
      "sha256": "20772e22cd0e31cca5752d793c2130e2672fb560fff32d3acaf065a30b59940a"
    },
    {
      "path": "backend/src/learning-core/adapters/http/v1-legacy-response.ts",
      "sha256": "83724404e883843c1c856b37103d53e91af61adbffce44afefcba2741b019368"
    },
    {
      "path": "backend/src/learning-core/adapters/in-memory/in-memory-chat-completion.adapter.ts",
      "sha256": "7d63e19f328be3e7909aad6b59a3a2d47a70df490358860bc82349628cffbb9c"
    },
    {
      "path": "backend/src/learning-core/adapters/in-memory/in-memory-correction-attempt-processor.ts",
      "sha256": "d35fe8e8759d8794f4ed2db1ca63bcb0e70fa31d7be369597c74d8ac4c80b891"
    },
    {
      "path": "backend/src/learning-core/adapters/in-memory/in-memory-embedding.adapter.ts",
      "sha256": "8d15cf372de5bbca3b4feea6d61a29c2c16fed8e9e775ec21fea27386d747bf7"
    },
    {
      "path": "backend/src/learning-core/adapters/in-memory/in-memory-intervention.ts",
      "sha256": "002e6960eabd11f970237bbc63bed94a02cbb756c45956771437da548ee06998"
    },
    {
      "path": "backend/src/learning-core/adapters/in-memory/in-memory-learning-unit.ts",
      "sha256": "50e62d5e845073382f75edcd6b250ceeea0002ba355ff7f64042e1ea5cf65ba3"
    },
    {
      "path": "backend/src/learning-core/adapters/in-memory/in-memory-paper-assessment-attempt-store.ts",
      "sha256": "fbd153a77cc652415f315c3963e8f1d5d5ba386b2841cc8eba051b5ec8e21d0c"
    },
    {
      "path": "backend/src/learning-core/adapters/in-memory/in-memory-paper-assessment-batch-store.ts",
      "sha256": "d67cfb3611b70e144267b4ce17f2c4df2280013543f872f6db3b78e310ce7acb"
    },
    {
      "path": "backend/src/learning-core/adapters/in-memory/in-memory-paper-assessment-ocr.ts",
      "sha256": "26c235c13b5336af7148fce94c2101f3d3dcc491cc8b7e870e9c0a2683d60a81"
    },
    {
      "path": "backend/src/learning-core/adapters/in-memory/in-memory-paper-assessment-upload.ts",
      "sha256": "5dfe13f2090ecddaa497d7cb9b1ae359d156f0cd1f63619dd5a83ca252981d6d"
    },
    {
      "path": "backend/src/learning-core/adapters/in-memory/in-memory-reviewed-whole-paper-store.ts",
      "sha256": "29cd4c16ad372dd7a551fc6362e12bcfa1d9d7e866fc1dfc5eda0ab3e1a09a4f"
    },
    {
      "path": "backend/src/learning-core/adapters/in-memory/in-memory-variant-practice-attempt-processor.ts",
      "sha256": "ae630bf1048a47a2de8d828cfc3b1a8f477c971fb8e4b937f613512ec662ac0f"
    },
    {
      "path": "backend/src/learning-core/adapters/legacy/content-supply-compatibility.ts",
      "sha256": "4ba8c954f4e6af7a70d302fdbabb057a4c24a81fde0e3d6455865d4c74af8697"
    },
    {
      "path": "backend/src/learning-core/adapters/legacy/legacy-tutor-learning-unit.ts",
      "sha256": "e8c97bbccffdb05dc2b423637f49d27aba9b8089d319126e19ad9244a729e123"
    },
    {
      "path": "backend/src/learning-core/adapters/llm/llm-teachback-evaluator.ts",
      "sha256": "40aa20786282251e9edc8173bafbe7e37266e85439fa9e5e6d2fd3762e4e1902"
    },
    {
      "path": "backend/src/learning-core/adapters/llm/llm-teacher-task-grader.ts",
      "sha256": "1085e97a7cd21e873d198c93a9e52f11c64c52d95d8cadce0acbda12a8e92d4a"
    },
    {
      "path": "backend/src/learning-core/adapters/nest/paper-assessment-recovery-pump.ts",
      "sha256": "8f8eb38d8064baecd9ae9e9631cb47d9041cace60e40631ee7cf5ff0baa3f106"
    },
    {
      "path": "backend/src/learning-core/adapters/nest/reviewed-whole-paper-publication-recovery-pump.ts",
      "sha256": "a44959709b33d5d2a601228b6798f2bdf86c721be28c1dc78566a7254ac8f5bd"
    },
    {
      "path": "backend/src/learning-core/adapters/ocr/local-paper-assessment-ocr.ts",
      "sha256": "9ec1c582db77b0cb9fa1f08ddeadb8a0d27686ea877f688323f19aef536e52fe"
    },
    {
      "path": "backend/src/learning-core/adapters/ocr/local-reviewed-whole-paper-ocr.ts",
      "sha256": "4256db1e805c2348619860ca4ee3597b988b6a467faf8ff38325fe56a2c014a1"
    },
    {
      "path": "backend/src/learning-core/adapters/ocr/unavailable-paper-assessment-ocr.ts",
      "sha256": "bdf0814b4ef1bd5bf95491da13133e31cc4868b6d53724c737f5aeaf1a150727"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma-tutor-answer-identity-owner.ts",
      "sha256": "7a89fd36e6ba4af29d82f3b9cbb5088ad381e1f7d07840be87adb49eb7bf4cf3"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-correction-attempt-processor.ts",
      "sha256": "9e279a554da6ed6f13e469c9d30d99e70f335f26e8fd2734d40f2ff4009458e3"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-learner-today-task-reader.ts",
      "sha256": "6b831a54a191f71d8a8fd49a6a037378dad66231361428ae27bdd404584f3990"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-learning-task-scheduler.ts",
      "sha256": "1452ed0e917cefb60c9664eafd461143437ed1e6bf3d965b190f2e206e8fe966"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-micro-assessment-grader.ts",
      "sha256": "5a60433fb1d96017ac9ad6c8d8ea3258cd3c1a6109af8abbfaea7bc712f36678"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-micro-assessment-recorder.ts",
      "sha256": "f8050a6c319910c364bd812ddfd28ee428cee0082008f114cc1fc1afe72285b3"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-paper-assessment-access.ts",
      "sha256": "72f6198ea2157f5240aaf22be92bf9f0812c797bea7460f434aa56705ca67deb"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-paper-assessment-attempt-store.ts",
      "sha256": "c348ebd233c6651bf34c0215ff916ca1b59273a2281cfbbe742f18244893dc99"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-paper-assessment-batch-finalized-outcome-source.ts",
      "sha256": "bdc3aa1ff7376165c0d1f886fa67883fff067b39ae243168c8b08fcb800c84f8"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-paper-assessment-batch-result-snapshot-source.ts",
      "sha256": "1f7fe4f9e37730670a8f6fb0441466f59e91f3b03c1cda0eaacb490dce63e8a9"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-paper-assessment-batch-store.ts",
      "sha256": "4438897908c4b6f16d3292070f0db8d382be4c53063658ce13b7e868d47a7c52"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-parent-support-processor.ts",
      "sha256": "3a300de41f3222b21632eb4bc72b7963b870c10d994622ea11b9c29e55d22e53"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-plan-item-materialization-processor.ts",
      "sha256": "14bd32f9c2a25f46b8d1aa6c821af535a8b50f087125ea58d169aefcfd86c4e1"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-reinforcement-cycle-recovery-source.ts",
      "sha256": "b7a630600b7bfeee66df0b2dd508fc3e77e5ac2e2976a8abec2770e8941a0be6"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-reinforcement-practice-source.ts",
      "sha256": "ac8f6fde94e18c9f82adf1abbf96f43c210832912f3c4080d29446a49cbdc4ba"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-reviewed-whole-paper-manual-revision-store.ts",
      "sha256": "f6c2f7f7f871dc4fe0c84b2c2c6a6785ec8fd2c76379367191ffaf31eb204074"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-reviewed-whole-paper-store.ts",
      "sha256": "5854e4311efcc3b306dbf9ca3c9c5441eacc82b3af6b522b0a9e800663085df3"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-spaced-retest-question-source.ts",
      "sha256": "9d9b83997fca6340ce2404ed2fc53ad4a357c9e507b2879a2ad30fa1df55cbd0"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-spaced-retest-recorder.ts",
      "sha256": "f8db315dde018f716fbbd213475ec6835165a79c312fc7df1eac16f44622c387"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-task-completion-processor.ts",
      "sha256": "f95ffbc446ea191ea21342ea109e6c65633365c47b5ecb7eb7b2a505f7050c0a"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-tutor-conversation-knowledge-base-access.ts",
      "sha256": "020a5532aa6fd93dc295460bca8449e17e1552b139608041dc6700f46947c210"
    },
    {
      "path": "backend/src/learning-core/adapters/prisma/prisma-variant-practice-attempt-processor.ts",
      "sha256": "8c4ce9c32685730d29e5cc235f114f4014eb1c0f513db2041d0e8d9587ba15e3"
    },
    {
      "path": "backend/src/learning-core/adapters/upload/private-paper-assessment-upload.ts",
      "sha256": "224616f5ddd84124459e501763530375707ffb29ce8b014063bca91581080427"
    },
    {
      "path": "backend/src/learning-core/assessment/adapters/prisma-learning-assessment-store.ts",
      "sha256": "d61140883c47e936c85d947ded27cbba356d24e42716f85bec1c1a961f488edf"
    },
    {
      "path": "backend/src/learning-core/assessment/implementation/learning-assessment-handler.ts",
      "sha256": "5bfce61b6e3ab40757d8e5bc0eea81911b6789d4c33f73ffb01b20e0ad5729d3"
    },
    {
      "path": "backend/src/learning-core/assessment/learning-assessment.nest-module.ts",
      "sha256": "5f609aec7de8815c48ecf5ee31247735e9fe27d80eb2279bb65bc877ab725ec3"
    },
    {
      "path": "backend/src/learning-core/calendar/learning-calendar-policy.ts",
      "sha256": "427110d0ba8d0476025b7df48f35579abb7dc3c052f9579f6bdbf60907ac76c5"
    },
    {
      "path": "backend/src/learning-core/coach-action/adapters/prisma-learning-coach-action-store.ts",
      "sha256": "34385b87c350b31f404eef53ba32357ea7acb33e8d10fd777faf51dd0b802248"
    },
    {
      "path": "backend/src/learning-core/coach-action/implementation/learning-coach-action-handler.ts",
      "sha256": "b34b8f6fa4e1dd029c958f110322322c974060660d4c9543740d1f9093663e26"
    },
    {
      "path": "backend/src/learning-core/coach-action/learning-coach-action.nest-module.ts",
      "sha256": "77ddd959371bd13df2776d2e9c302cdd8199e82165d09b97957d1d4eebb39c56"
    },
    {
      "path": "backend/src/learning-core/coach-action/public/v1/index.ts",
      "sha256": "f1e27dbc9840884c671a2d657a9c1d2bcd139aa41356c48de9089b20dba223d8"
    },
    {
      "path": "backend/src/learning-core/coach-action/public/v1/learning-coach-action.interface.ts",
      "sha256": "215864c9b4b52f6bf8ef45ada271b60c149eb1dbffc42c21d97cf9dfa6654345"
    },
    {
      "path": "backend/src/learning-core/collaboration-reminder/adapters/in-memory-collaboration-reminder-store.ts",
      "sha256": "f76f5ca8cd1cc24283ce6bd1f29aaad878f8ef908a329de2bb7d24740c17e748"
    },
    {
      "path": "backend/src/learning-core/collaboration-reminder/adapters/prisma-collaboration-reminder-store.ts",
      "sha256": "6e345425dd9c8ed4907b8ed2dedca7a76a63a848a98e08231ff7831770905dd3"
    },
    {
      "path": "backend/src/learning-core/collaboration-reminder/collaboration-reminder.nest-module.ts",
      "sha256": "516fc51fca07159e66ec40fd9c3a5f78c1c06f0a9663b464bec25ccda834a719"
    },
    {
      "path": "backend/src/learning-core/collaboration-reminder/implementation/collaboration-reminder-handler.ts",
      "sha256": "5925528b0b14d0e540c9c473fa511aa9dcfee2ceebb7f4552332ad1ba87cb605"
    },
    {
      "path": "backend/src/learning-core/collaboration-reminder/public/v1/collaboration-reminder.interface.ts",
      "sha256": "58801a3455484f760b0e0d938667bee417f4ac6ffbce4ea2c5bf2f28cb254073"
    },
    {
      "path": "backend/src/learning-core/collaboration-reminder/public/v1/index.ts",
      "sha256": "9a5c741f642fe1fc767dcbe09743d23e9bbbdf6f9fdf2f466e62f5cad5333915"
    },
    {
      "path": "backend/src/learning-core/collaboration-reminder/public/v1/tokens.ts",
      "sha256": "d5cd5837f0f2cc68270217b006a63f87514895dfbfc98ab5707495c07ed6fa46"
    },
    {
      "path": "backend/src/learning-core/compatibility/learning-unit-evidence-context.ts",
      "sha256": "1332885ce0448464b1186bb6e77105f2aa3d560f3673d1c00ee4d2ba9635f8af"
    },
    {
      "path": "backend/src/learning-core/content/adapters/chat-textbook-question-generator.ts",
      "sha256": "b1752cab2e2cbaf0de3139ec866efd1596c74279d677f845314a80a7fc65d157"
    },
    {
      "path": "backend/src/learning-core/content/adapters/in-memory-content-supply.ts",
      "sha256": "e6e16c835b3af79c18811a0261c5a9ec7699e92dbdf8ec66739cbb1e077e3a27"
    },
    {
      "path": "backend/src/learning-core/content/adapters/in-memory-question-supply.ts",
      "sha256": "63b729f7cdaf3a4fb0e120495f0499fac961fa3bdfd95fe5bbd66701f4b454ea"
    },
    {
      "path": "backend/src/learning-core/content/adapters/in-memory-teacher-task-scope-resolver.ts",
      "sha256": "aef56e272f8a16c392e63702da562ea146acec35ea2412ce022f6de41f60dcf2"
    },
    {
      "path": "backend/src/learning-core/content/adapters/prisma-content-access.ts",
      "sha256": "148ae31948bc0d25252e6b3c8a35dace4ba2ac316b3ce856ee7d9f6e891acfc2"
    },
    {
      "path": "backend/src/learning-core/content/adapters/prisma-content-catalog.ts",
      "sha256": "3249c07dba023cb5a8772bac958fb5e9541bb0b6a265a70cf50eecaec79e4738"
    },
    {
      "path": "backend/src/learning-core/content/adapters/prisma-content-supply.ts",
      "sha256": "5047324f4480f25e453fdb91f537fabcd3bf5b5426baf056a79ce35fabb78f40"
    },
    {
      "path": "backend/src/learning-core/content/adapters/prisma-grounded-question-draft-store.ts",
      "sha256": "1683fbeccc8ec3c56e66136e8f5e3c109429f4de6726fe926f0b933db4d0b117"
    },
    {
      "path": "backend/src/learning-core/content/adapters/prisma-question-authoring-draft-store.ts",
      "sha256": "83f31b79cb600c7f8f2411d18984f89b76ac4786d192cc68458b8427b3d18fed"
    },
    {
      "path": "backend/src/learning-core/content/adapters/prisma-question-authoring-scope-guard.ts",
      "sha256": "34867aa9fa72b3918499e3655dda4efdacc5a20f134dea350ebd7c189bf25f28"
    },
    {
      "path": "backend/src/learning-core/content/adapters/prisma-question-import-batch-preview-reader.ts",
      "sha256": "b9525e1044b3feae6018c6dad0f8454a7819f2a0e41570151f56ab528c5a75ed"
    },
    {
      "path": "backend/src/learning-core/content/adapters/prisma-question-selection-snapshot-reader.ts",
      "sha256": "f16163bb60584dae1ad7afb55293fbe9174b8cc922c14228b39cae16e579cfc6"
    },
    {
      "path": "backend/src/learning-core/content/adapters/prisma-question-supply.ts",
      "sha256": "fafd37312f1536217aa2cfa5d53c19fe24885b403e7fa64135c4beff631be5c1"
    },
    {
      "path": "backend/src/learning-core/content/adapters/prisma-teacher-assignable-content-source.ts",
      "sha256": "4395af755255b1ceca765c22f3607b7c46b380df660e2fe3b7b5a1b63fc53946"
    },
    {
      "path": "backend/src/learning-core/content/adapters/prisma-teacher-task-scope-resolver.ts",
      "sha256": "9b82a103f60459ae63e9eed226c123df8d55c676ffb1777213df0159b1e7d9e4"
    },
    {
      "path": "backend/src/learning-core/content/adapters/prisma-versioned-lesson-evidence-reader.ts",
      "sha256": "65345201fa0ce176271a503e17e4cab946f2063b07569da0e210c4cf2fc193de"
    },
    {
      "path": "backend/src/learning-core/content/adapters/private-source-file-reader.ts",
      "sha256": "db377f76765a320783a27b0d455456c0f0151d0c2525db3840c86ebd133b68f2"
    },
    {
      "path": "backend/src/learning-core/content/content-supply.nest-module.ts",
      "sha256": "680f3b0a41b7d74372277030ee1b1d704db7ee100834482c86ac88274f575af1"
    },
    {
      "path": "backend/src/learning-core/content/implementation/ai-generated-question-bank.ts",
      "sha256": "90e3cf8b89b159714766eac57641e7ded91aa839ac495146a43457ce97b91544"
    },
    {
      "path": "backend/src/learning-core/content/implementation/canonical-content-supply.ts",
      "sha256": "1622dcfdd793d882078b3343a19623ea863a82e3055b1f59e5710f335d4a234a"
    },
    {
      "path": "backend/src/learning-core/content/implementation/content-access.ts",
      "sha256": "ffd612db95e91fee264fe40db02ab5df36b681e0294ff2e98fd6058ab60e8b0e"
    },
    {
      "path": "backend/src/learning-core/content/implementation/learning-assessment-question-selection-owner.ts",
      "sha256": "1954f6825b6abfbec69c6ac91a98b757b7e397518869a4740fda99f98118aed6"
    },
    {
      "path": "backend/src/learning-core/content/implementation/learning-round-content.ts",
      "sha256": "4872ba5911658935e73116bfa598c5e586b6a753a54cab350207f4643cfa58a9"
    },
    {
      "path": "backend/src/learning-core/content/implementation/learning-round-question-selection-owner.ts",
      "sha256": "d44f9932f23d5fb1ed589831099dd7ffdb22aea3b9465ff3f64d0b9cac9bb75c"
    },
    {
      "path": "backend/src/learning-core/content/implementation/lesson-grounded-question-supply.ts",
      "sha256": "71e3cfdf16f685006dda5b2043116adfa52480ac73719bc5216a0753601e89b7"
    },
    {
      "path": "backend/src/learning-core/content/implementation/paper-question-selection-owner.ts",
      "sha256": "b044529312e472d2cb41aef20e6f730007b5410254be4698831d8127fc0a7a2c"
    },
    {
      "path": "backend/src/learning-core/content/implementation/question-authoring-owner.ts",
      "sha256": "883a0cfcf35c9b1667d76e00725fec68c99c27f28d14ae39aadbef60a9175046"
    },
    {
      "path": "backend/src/learning-core/content/implementation/question-authoring-row.ts",
      "sha256": "a93543131efdfcdb255fdb6a5fd3e90743857e08dc492e59d3335a31c86e5065"
    },
    {
      "path": "backend/src/learning-core/content/implementation/question-authoring-scope.ts",
      "sha256": "c8185f28ad8b28e6389334deabbf695b200e508ee0ceddd1921922b92c0448dd"
    },
    {
      "path": "backend/src/learning-core/content/implementation/question-bank-markdown.ts",
      "sha256": "95165e76d3ef8e14034c0a4e76582eee7e85989d1e0971648b2b0cb2821426c2"
    },
    {
      "path": "backend/src/learning-core/content/implementation/question-review-owner.ts",
      "sha256": "6b4721bd704bd8870991539b4b2410a27b1e4ceb28cda518ecd02caeb9f6fdc8"
    },
    {
      "path": "backend/src/learning-core/content/implementation/question-selection-grader.ts",
      "sha256": "aaa3c280c846a1e2f4aae02bcc4034421f9a391fa690b26f4b69f36d01655ae7"
    },
    {
      "path": "backend/src/learning-core/content/implementation/question-selection-snapshot-reader.ts",
      "sha256": "a902aec7c1c81be2581b3611d8e21660075b19fc81bd21816beb5a5447610f54"
    },
    {
      "path": "backend/src/learning-core/content/implementation/reviewed-question-content.ts",
      "sha256": "a041d7b7eb66703e005ca5426e384047dce8e94d02d13258966471c3ea309fc5"
    },
    {
      "path": "backend/src/learning-core/content/implementation/reviewed-question-selection-snapshot.ts",
      "sha256": "9e3f4af15c169c70b87a65eaf366cffdac3198fd9e7f6073cc3e9de03506a059"
    },
    {
      "path": "backend/src/learning-core/content/implementation/reviewed-whole-paper-question-snapshot-owner.ts",
      "sha256": "aba5947b6055e1a8bbcf9ed584587590e4d9d95ca60477e59dadbe7bbfbf39af"
    },
    {
      "path": "backend/src/learning-core/content/implementation/teacher-assignable-content-source.ts",
      "sha256": "00d9c89b7ed888acf24e95af72c5a8be0b0387fc9ffe85eee42fabf2a893e9e1"
    },
    {
      "path": "backend/src/learning-core/content/implementation/teacher-assignable-cursor.ts",
      "sha256": "db67ea5ac6c40952890b17c4968cd62e670347930d7dadfa3bb6e3cb7a846f35"
    },
    {
      "path": "backend/src/learning-core/content/implementation/teacher-task-question-selection-owner.ts",
      "sha256": "498bd57755c28c86ad5fecfa7b4edce31c9ceadffdbc92e085d99c15a3a70ae9"
    },
    {
      "path": "backend/src/learning-core/content/implementation/teacher-task-scope-resolution.ts",
      "sha256": "783f23678639bb09af21bf07f03dadd1fe37696ea29c48ef0f5eb2be4a00a764"
    },
    {
      "path": "backend/src/learning-core/content/implementation/written-response-content.ts",
      "sha256": "ad62b08fa3165f9a82716f856df478f41be5400745001741086f41cdf2c75cce"
    },
    {
      "path": "backend/src/learning-core/content/public/v1/content-catalog.interface.ts",
      "sha256": "d2a8ec70aef000bcb39a3a024c29c369ae7ceed418c61a16e3bd3b4cdb08f6ad"
    },
    {
      "path": "backend/src/learning-core/content/public/v1/content-supply.interface.ts",
      "sha256": "0ddcb97b354d0bb940a14536ddfc3a69eb8a4cddb5955ed40362a18e0d22c5d8"
    },
    {
      "path": "backend/src/learning-core/content/public/v1/index.ts",
      "sha256": "99a4f18ce523bbc4c3b85e45b7a702b7195a4a010a4c772d9026957a4811ea61"
    },
    {
      "path": "backend/src/learning-core/content/public/v1/question-supply.interface.ts",
      "sha256": "2253ccc0d0d3baad0cfd7a8b3881cad3992cc6fe96e6531944c1a52f62f05154"
    },
    {
      "path": "backend/src/learning-core/content/public/v1/tokens.ts",
      "sha256": "ad3daf60bd93cacadc6f9547f2539e926dbdf34438802d9c0e177bb54b05f5c4"
    },
    {
      "path": "backend/src/learning-core/correction/adapters/in-memory-wrong-question-book-reader.ts",
      "sha256": "4f7c24b3c4b3a6a828ca7638a4b70fe3d8724c32c16e816c696be14dce7cbd80"
    },
    {
      "path": "backend/src/learning-core/correction/adapters/prisma-wrong-question-book-reader.ts",
      "sha256": "a5efb8a11bde33047de6ef36633545a3ae5db32778e54beeb7e1c0b366094f59"
    },
    {
      "path": "backend/src/learning-core/correction/adapters/prisma-wrong-question-lifecycle-processor.ts",
      "sha256": "a1c264bcaf68fc06482510644e5ca5f41702c0b7be4132ed095709b2b1c62bd3"
    },
    {
      "path": "backend/src/learning-core/correction/adapters/prisma/post-class-wrong-questions.ts",
      "sha256": "e7788b8f71fc6eec7df68fbf48c34407bd529d5ccd651a5ec67b8acff40d39c7"
    },
    {
      "path": "backend/src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state.ts",
      "sha256": "d9a2b234b1d04b6856f99e9b16a51d1c501b90c7382f1b5e2cbab3259b0545ce"
    },
    {
      "path": "backend/src/learning-core/correction/adapters/test-center-teacher-reviewed-wrong-question-recorder.ts",
      "sha256": "ea82ac5b965b303dd32634bd5256a8495ed0d091ef889e8f63eb5e3cffd2726c"
    },
    {
      "path": "backend/src/learning-core/correction/implementation/wrong-question-book-handler.ts",
      "sha256": "a5546be7b0a83e23c770ed1d740ae0353b47dcb035a7bea20c81f6678efe7cd5"
    },
    {
      "path": "backend/src/learning-core/correction/implementation/wrong-question-book-legacy.ts",
      "sha256": "94e945eedb8007d5d32abd627033ff5d1f781f6c180138b7fd415b11e0545e21"
    },
    {
      "path": "backend/src/learning-core/correction/implementation/wrong-question-book-reader.ts",
      "sha256": "f827b235b6bad9b05c538ffaffce1948142e495ba8b80bf6ad1920c90ba0d60f"
    },
    {
      "path": "backend/src/learning-core/correction/implementation/wrong-question-lifecycle-coordination.ts",
      "sha256": "690586e9eef3571428549760baf6403551c4b105d7370b3c7a741c4ccb0dfe40"
    },
    {
      "path": "backend/src/learning-core/correction/implementation/wrong-question-lifecycle-writer.ts",
      "sha256": "1b2291532bc62b1370f3cfcdc7dc71d7d4512539a444a99a30943cb211f8c30a"
    },
    {
      "path": "backend/src/learning-core/correction/implementation/wrong-question-progress-history.ts",
      "sha256": "9a5eaf0a3fc946cdb2a9a64dcc4474a817d7759885c8460c19cedc0fe4b10fea"
    },
    {
      "path": "backend/src/learning-core/correction/public/v1/index.ts",
      "sha256": "4ea16e68e0c72ed21ec60f0a4e70dbd7347e20ae104d8dd3889c6c9d7519cbe2"
    },
    {
      "path": "backend/src/learning-core/correction/public/v1/photo-collection-owner.interface.ts",
      "sha256": "ab45ad58dabe9504dd1e7a278a1fa04ff182af852bebb31ec97bfdbc2aa452a9"
    },
    {
      "path": "backend/src/learning-core/correction/public/v1/tokens.ts",
      "sha256": "48ba173474d0407f7e2f83a4cf1b406bd3ebf08cb8a5dd02c2e852457eed4e37"
    },
    {
      "path": "backend/src/learning-core/correction/public/v1/wrong-question-book.interface.ts",
      "sha256": "d976558f4887ac2de23d41223deffab00bcee5dc6b52d17cbd2951460af6b60b"
    },
    {
      "path": "backend/src/learning-core/correction/public/v1/wrong-question-coaching-owner.interface.ts",
      "sha256": "91e2e0f25b914dd801b793c75d71bbc93394c2b7cdfc4d55c85ceaa4ced616e8"
    },
    {
      "path": "backend/src/learning-core/correction/public/v1/wrong-question-notebook-owner.interface.ts",
      "sha256": "3bcd6dd48007ccf55e371b574cfc7f9003ccd73ae2a55cfb05377749764173da"
    },
    {
      "path": "backend/src/learning-core/correction/wrong-question-book.nest-module.ts",
      "sha256": "e3becf80f8786c1f3a80b7ffd43f4f6bcf37e76a75d83d5b87f62e9ea88719db"
    },
    {
      "path": "backend/src/learning-core/events/adapters/in-memory/in-memory-learning-event-outbox.ts",
      "sha256": "c401867bca4daf3aacceae3f58ffa5719b441393da802384c471f1b8171b4882"
    },
    {
      "path": "backend/src/learning-core/events/adapters/in-process/in-process-learning-events.ts",
      "sha256": "bea217d487999e57689100820ea83739a722c0ff0c85225bd858b91043068264"
    },
    {
      "path": "backend/src/learning-core/events/adapters/nest/learning-event-outbox-pump.ts",
      "sha256": "583ddad89c7df6ad4abbdb54b895dd443b76e8255313e4e0b7a8aacfc8cc5251"
    },
    {
      "path": "backend/src/learning-core/events/adapters/nest/persisted-learning-events.ts",
      "sha256": "f9e9cd0529e557721c3e901558540a2d521695cc6b6d32eeaf84ca057a5f8638"
    },
    {
      "path": "backend/src/learning-core/events/adapters/nest/teacher-task-follow-up-lifecycle-subscriber.ts",
      "sha256": "243f1a306bbbba84476ea6d33e331465a970a240d981ebb11faf2d8eea72c16b"
    },
    {
      "path": "backend/src/learning-core/events/adapters/prisma/prisma-learning-event-outbox.ts",
      "sha256": "bd8bd97fdfee2d27e0bb1f3da52a2c383d9298f21f911e4e790f411213aee9fd"
    },
    {
      "path": "backend/src/learning-core/events/implementation/learning-event-outbox-dispatcher.ts",
      "sha256": "06ae4980535a57dbf2c1e20ffdc63cd893ad0e42e7829fd7d52a2633ba91d89e"
    },
    {
      "path": "backend/src/learning-core/events/implementation/learning-event-outbox.ts",
      "sha256": "441b046b510bc71ad772c3e1f2f39d2d56e0ae3c904dcd7f9cbc717c28b64612"
    },
    {
      "path": "backend/src/learning-core/events/implementation/teacher-task-follow-up-lifecycle-reconciler.ts",
      "sha256": "2521cb560e278f1308586cf088fe4d513f467872ed79cf0dd3b7ad7b52db5ef3"
    },
    {
      "path": "backend/src/learning-core/events/learning-events.nest-module.ts",
      "sha256": "33338b4df65d7e25f1d63b2ded278c28d437b544a3ebf8176cb9d7925c22746f"
    },
    {
      "path": "backend/src/learning-core/events/public/v1/index.ts",
      "sha256": "d6efcfd18213c09fe6acd1f9261b0e35dab65e160a4aa927da70e224e0891321"
    },
    {
      "path": "backend/src/learning-core/events/public/v1/learning-events.interface.ts",
      "sha256": "075c156392e8f32bcb5a252c7b3e22f6f7009d58c114d480c528185bb46fa70d"
    },
    {
      "path": "backend/src/learning-core/events/public/v1/tokens.ts",
      "sha256": "d9948eed5a05642980cfbc12d3842e6c5da264b969144131aefb4651972a711e"
    },
    {
      "path": "backend/src/learning-core/evidence/adapters/in-memory-learning-evidence.ts",
      "sha256": "e341e799c9c14e1a2846805a697ae880162a33f8e8275b56cf845012981e702d"
    },
    {
      "path": "backend/src/learning-core/evidence/adapters/prisma-learning-evidence.ts",
      "sha256": "23599eb533f45edb9b36a7becc0232acc8599afcf17b9290a854d1b7c6bad400"
    },
    {
      "path": "backend/src/learning-core/evidence/implementation/evidence-payload.ts",
      "sha256": "556c0770b0bd46c6d98e5de81662e586286b887880b7730e07581ca5fcd14abc"
    },
    {
      "path": "backend/src/learning-core/evidence/implementation/learning-evidence-recorded-event.ts",
      "sha256": "b81233a4255de49f76da488481be972cbc12bacc9242c57b5956f4268518f091"
    },
    {
      "path": "backend/src/learning-core/evidence/implementation/learning-evidence-source-version.ts",
      "sha256": "01eb888af1ab14b8ad2cfa84e13caa8ac45e952a6c790caec1c5f8b60eea733b"
    },
    {
      "path": "backend/src/learning-core/evidence/implementation/periodic-summary-committed-evidence-fence.ts",
      "sha256": "afe00521edb504d976cbe8700a429ce7b99124fd966994da0424df357f28a280"
    },
    {
      "path": "backend/src/learning-core/evidence/implementation/validate-learning-evidence.ts",
      "sha256": "5846d4ae0a7987c62e5a24b1ac7dba3bac66ab01944fe490f3dfcc5585cf34da"
    },
    {
      "path": "backend/src/learning-core/evidence/learning-evidence.nest-module.ts",
      "sha256": "15e89498f8fa34ecfc2c42b963657d869ddfc2b15bf5a10ee96b5259736d1451"
    },
    {
      "path": "backend/src/learning-core/evidence/public/v1/index.ts",
      "sha256": "03bb5595f13e6bc6d4aa6cf9dd4d8c1f2110d66a2e76c59bf497818968240add"
    },
    {
      "path": "backend/src/learning-core/evidence/public/v1/learning-evidence.interface.ts",
      "sha256": "d3e32dd6f3e4c268d74747273a39cdeb78dc6ca0e66b0d744d6feba48064aef5"
    },
    {
      "path": "backend/src/learning-core/evidence/public/v1/tokens.ts",
      "sha256": "795f852812281bdf9cde9d161c7950de56722dc01f0cb31966a79f2e6d341f03"
    },
    {
      "path": "backend/src/learning-core/five-step/adapters/prisma-lesson-five-step-store.ts",
      "sha256": "8d332c1b9aba9d1b602cfb12ca56a2c3b27f2880a730c7f3e392b0d9bc3f81f6"
    },
    {
      "path": "backend/src/learning-core/five-step/five-step-summary.nest-module.ts",
      "sha256": "f3750736485382ce927bf52ce4adc2dc9bd9000a1df86f56d653ef25a5a3c744"
    },
    {
      "path": "backend/src/learning-core/five-step/implementation/five-step-reflection-answers.ts",
      "sha256": "766cc1216710b519393ab6de6b353302412d637c8c223693a6a42c57737db0cc"
    },
    {
      "path": "backend/src/learning-core/five-step/implementation/lesson-five-step-progress-handler.ts",
      "sha256": "f545885f0dab5354db777f9df41caed9ce19e2a2a8ac59bc9b66f89f88435d57"
    },
    {
      "path": "backend/src/learning-core/five-step/implementation/lesson-five-step-store.port.ts",
      "sha256": "a821b0bfdd9a02404062d82688053f5d355259842bf5ce7e3f88948d6e4db824"
    },
    {
      "path": "backend/src/learning-core/five-step/implementation/post-class-completion-evidence.ts",
      "sha256": "5ff5f39b610f73b8c41f34f51dbcbc558bb1938640e52dd64a4cd9f2a73ce190"
    },
    {
      "path": "backend/src/learning-core/five-step/public/v1/five-step-summary.ts",
      "sha256": "3c202ffcff4d07f65fa4383fa923da19ec1b2add0277dda6d5fa2fc2c47e0a7e"
    },
    {
      "path": "backend/src/learning-core/focus/adapters/in-memory/in-memory-device-focus-port.ts",
      "sha256": "da2bd673b9c958085075bb6518afdabac12d507a0f0869be02cb63c20e911d9c"
    },
    {
      "path": "backend/src/learning-core/focus/adapters/in-memory/in-memory-focus-timeout-scheduler.ts",
      "sha256": "9b207dfb0e159c251a08736d878222e17cc556648ee499ad522a9a7b86243b0d"
    },
    {
      "path": "backend/src/learning-core/focus/focus-session.nest-module.ts",
      "sha256": "3f39b9bb94087efcb6c6926bc8d889dff85b3e9ed6c72d4442cd42e7a043e08d"
    },
    {
      "path": "backend/src/learning-core/focus/implementation/focus-session-handler.ts",
      "sha256": "24d135428d5e3f03eb79a85435668893460c0ddd10bbcaf4ab66273e8b9aadeb"
    },
    {
      "path": "backend/src/learning-core/focus/implementation/focus-session-ports.ts",
      "sha256": "4601a4111bd5fa0ac78a158e1cb5da9a681710eb5c82250ae4455a48eb7acd3f"
    },
    {
      "path": "backend/src/learning-core/focus/public/tokens.ts",
      "sha256": "d01b0606c7123841a5c46789efcc05368b2b8bdce78a20486ac9e1d5854b0df7"
    },
    {
      "path": "backend/src/learning-core/focus/public/v1/focus-session.interface.ts",
      "sha256": "ca62593157ddcfa0c00232be1ab5e3904f1203414c7f726699905f2081a45f04"
    },
    {
      "path": "backend/src/learning-core/focus/public/v1/index.ts",
      "sha256": "bb3abaa60306c1f5b52d63f3cb189f3e9aa821a8002aad832c6f155ff9ddbab2"
    },
    {
      "path": "backend/src/learning-core/implementation/answer-normalization.ts",
      "sha256": "b2d0b42a2c45963a01b13ff828720ef6e2b468f92f40d4eec62048a1121a7ccc"
    },
    {
      "path": "backend/src/learning-core/implementation/canonical-learning-ref.ts",
      "sha256": "b6ce48a77e96d2baa19bb21fd2e3b1e8a79c6e40d9a0cb3ecd911e1ce378da8b"
    },
    {
      "path": "backend/src/learning-core/implementation/correction-handler.ts",
      "sha256": "d557df315370e39b325e4ae4d6f53c20240a2979f9a169bd7d771f1f17fa36b9"
    },
    {
      "path": "backend/src/learning-core/implementation/intervention-handler.ts",
      "sha256": "0fd466c7c51dfd5cea1c6cde8e60ddc20a0c1bf96b0d0a5294dc67c8ead2ab37"
    },
    {
      "path": "backend/src/learning-core/implementation/intervention-ports.ts",
      "sha256": "994cbbfa344fc78ee56459743399d74325a9c4686fffbd0eecfb1d5d5de52726"
    },
    {
      "path": "backend/src/learning-core/implementation/learner-course-project-access.ts",
      "sha256": "2021c9f21815577a003784b6e4f7a3dcf82a5aed7bc035ccd9436d8baaf4bd11"
    },
    {
      "path": "backend/src/learning-core/implementation/learning-projects.ts",
      "sha256": "c5724c53fa197e5eb5c1ac760600380f0d9b8391ce8a6b401e8a5c98eda98790"
    },
    {
      "path": "backend/src/learning-core/implementation/lesson-source-version.ts",
      "sha256": "351abbf5a7bdc74394a6d767e50c6ac09a7bd0e50081d3238a847890a2e4d517"
    },
    {
      "path": "backend/src/learning-core/implementation/micro-assessment-handler.ts",
      "sha256": "360e1f3b8b5fd9d41262a9089f9c5f88c9c0022609b7fe39804df9c5fcbf6465"
    },
    {
      "path": "backend/src/learning-core/implementation/normalize-learning-core-error.ts",
      "sha256": "f0a0693997a9eb74d957dccbf155f9c608a62fba1ccf87df20b58c85655fca2d"
    },
    {
      "path": "backend/src/learning-core/implementation/paper-assessment-batch-handler.ts",
      "sha256": "f8cf450cab11ac31c23889f0c444aabe3c8d8745ea8e9c74e0b2b8fa160b9c84"
    },
    {
      "path": "backend/src/learning-core/implementation/paper-assessment-batch-intake-orchestrator.ts",
      "sha256": "57211474f0a6e9c33b68fd849161603fc942b789e08bb4f28feda0d90607adc6"
    },
    {
      "path": "backend/src/learning-core/implementation/paper-assessment-batch-progress-reader.ts",
      "sha256": "013221fa13a7314879d4fdac614c63f5ccebae8185bbbe359246924562ab75e8"
    },
    {
      "path": "backend/src/learning-core/implementation/paper-assessment-batch-result-access.ts",
      "sha256": "aeea6590a908cee24eeb73219857fd3d8976cb705b68c5cb96da048da66958e4"
    },
    {
      "path": "backend/src/learning-core/implementation/paper-assessment-batch-result-aggregator.ts",
      "sha256": "f9724361dd07f641e01c169e65f2866e0d40c7129b88c07acf39c811c4b918c9"
    },
    {
      "path": "backend/src/learning-core/implementation/paper-assessment-batch-result-reader.ts",
      "sha256": "8e2cdd41a41546b36f09452b2e6b94d5e8a2fbbcdd69da2679e7419657b7262e"
    },
    {
      "path": "backend/src/learning-core/implementation/paper-assessment-batch-result-snapshot-source.ts",
      "sha256": "13340ee11095d40968dd26bbc401ec5cf9a7a1b148d0737be0b1e2c90a230960"
    },
    {
      "path": "backend/src/learning-core/implementation/paper-assessment-batch-state.ts",
      "sha256": "95d411479ffb515cdc7d1d5a8378fbc129106479804c74ba837258a5dc026184"
    },
    {
      "path": "backend/src/learning-core/implementation/paper-assessment-batch-store.ts",
      "sha256": "f1ddf8f11e00bf5410039e4107c0df258fce04c436e0383e11337a8ccdec3d51"
    },
    {
      "path": "backend/src/learning-core/implementation/paper-assessment-confirmation-receipt-reader.ts",
      "sha256": "d0dba01ed3a469c6f261be7b8d1962393a2ccabbc0fac88deee39c1a1f7d7a3e"
    },
    {
      "path": "backend/src/learning-core/implementation/paper-assessment-handler.ts",
      "sha256": "8922d941bd24fff3cf67e2edfa2ea92d895253272928f776e283b269eee30eeb"
    },
    {
      "path": "backend/src/learning-core/implementation/paper-assessment-recovery-pump.ts",
      "sha256": "4649537fa6209298f5eff3c852a2d5e6159a190ae9bd6b03cdb3eed56827bc60"
    },
    {
      "path": "backend/src/learning-core/implementation/ports.ts",
      "sha256": "fd1ac447bed9c50bcd9385f8ede89d804cba8d885774716398a8da2f6ae208e5"
    },
    {
      "path": "backend/src/learning-core/implementation/reinforcement-cycle-handler.ts",
      "sha256": "dff0b97a199da221d3bf9005777e619e64526f6eacf2fbf62e28fdcd00706259"
    },
    {
      "path": "backend/src/learning-core/implementation/reinforcement-cycle-recovery-source.ts",
      "sha256": "02fcf9a7cba1d04d6e95478a7d8e41f8ebce23cecf1be8be546919f558ac59da"
    },
    {
      "path": "backend/src/learning-core/implementation/reinforcement-practice-handler.ts",
      "sha256": "18db16d03d8cee0c66f6c16f994ee8d87646d4084383e23b7611894d36c5df6c"
    },
    {
      "path": "backend/src/learning-core/implementation/require-command-learning-ref.ts",
      "sha256": "6cc7833fd0d6573b140c2eb51aa4adb6b69dd625ddc70a56bc2cce29e698c1bb"
    },
    {
      "path": "backend/src/learning-core/implementation/reviewed-whole-paper-authorized-reader.ts",
      "sha256": "da394120f4bde4c030d21be26cc622afa3a93537e4ce4c587779358a1cf4f091"
    },
    {
      "path": "backend/src/learning-core/implementation/reviewed-whole-paper-batch-authorized-reader.ts",
      "sha256": "60f32f0cd12b363005f3acb809d220690bca1d42d612cda903bac4f985fd1884"
    },
    {
      "path": "backend/src/learning-core/implementation/reviewed-whole-paper-batch-coordinator.ts",
      "sha256": "ba5a6312902e0abb037ace5535618c0d1526b83f0fd3ae61be40ac40d441976e"
    },
    {
      "path": "backend/src/learning-core/implementation/reviewed-whole-paper-handler.ts",
      "sha256": "7b21abaf85f64eaee79af91de0fbb83618ba80231158455433c2bf1d4d7e9023"
    },
    {
      "path": "backend/src/learning-core/implementation/reviewed-whole-paper-intake.ts",
      "sha256": "8a847dd285967b6e6031463945f20f9e31821558fdc7a41254043834008f09ce"
    },
    {
      "path": "backend/src/learning-core/implementation/reviewed-whole-paper-manual-review-handler.ts",
      "sha256": "57f12422fc2ed41851cebbf6bd009577f7cbf2b688f387d783fffc2ff2c04e5d"
    },
    {
      "path": "backend/src/learning-core/implementation/reviewed-whole-paper-manual-revision-store.ts",
      "sha256": "0e9de311c88d2a38a2bb02ce3e28a1f4f9c4d889cb55351dbc34ed9a68e8051c"
    },
    {
      "path": "backend/src/learning-core/implementation/reviewed-whole-paper-manual-revision.ts",
      "sha256": "a9b522e9a6ef9eb57035c0522f0ab0fa4e221ed9896ad9d29af3afc5b8a18d3c"
    },
    {
      "path": "backend/src/learning-core/implementation/reviewed-whole-paper-ocr-port.ts",
      "sha256": "b176a446a2703d74ba57e16c4c6a03fbe065c5625125d363fc0c1da587a7ba63"
    },
    {
      "path": "backend/src/learning-core/implementation/reviewed-whole-paper-publication-recovery-pump.ts",
      "sha256": "fe5ce188e5123bcc3ef923b412f0ceb1718f1340d7b58f70bcdd98d33bf6ae58"
    },
    {
      "path": "backend/src/learning-core/implementation/reviewed-whole-paper-state.ts",
      "sha256": "08d1c1c076f0ad1b72a53ad3580632a162efe58a55423fdd097196c384e39d8d"
    },
    {
      "path": "backend/src/learning-core/implementation/reviewed-whole-paper-store.ts",
      "sha256": "158dc56c96bba2e72644c51d699450ba3b33f92ab0d73d91d70cfd10563aa0fb"
    },
    {
      "path": "backend/src/learning-core/implementation/reviewed-whole-paper-workflow.ts",
      "sha256": "4dd9a69561d26bd0842bd5c4429c872b26df5d86f82c8dc0d2aa8626bdc1217d"
    },
    {
      "path": "backend/src/learning-core/implementation/routed-learning-unit.ts",
      "sha256": "adb946abe56d24015a5f3f1d4b39bb0931bcbaf8dda71be09e2612cf8de3c76a"
    },
    {
      "path": "backend/src/learning-core/implementation/spaced-retest-handler.ts",
      "sha256": "4865f344d38bf799993a227bbf241c262b7f309f04aaf537fc034a68f9a4726f"
    },
    {
      "path": "backend/src/learning-core/implementation/spaced-retest-question-handler.ts",
      "sha256": "2ec9bf487657ac25d24c31c3098d7fe4ae15b68269bb5fa2c931fe8ebc1714f7"
    },
    {
      "path": "backend/src/learning-core/implementation/task-learning-context-resolver.ts",
      "sha256": "1ebfeb0db86a6c481ac02f11ad9c5942d6b138d1a0dfb63e1ed2c9bc854b1e26"
    },
    {
      "path": "backend/src/learning-core/implementation/teachback-handler.ts",
      "sha256": "c617ec419b70f9e36e9ff4c19fc4b6fd9999171bbe8d95ec105f7002312edaf7"
    },
    {
      "path": "backend/src/learning-core/implementation/teacher-whole-paper-batch-mode.ts",
      "sha256": "fe1dc511fdaac2545ac8a147f047cd5e94255000e96bcba0a5900147a6cc83c0"
    },
    {
      "path": "backend/src/learning-core/implementation/tutor-answer-identity-owner.ts",
      "sha256": "32012d2b79a1434b4be0005151516bacfc58e1e533841cc7f1e4ec4033ddfc5d"
    },
    {
      "path": "backend/src/learning-core/implementation/tutor-answer-identity-transaction-participant.ts",
      "sha256": "7fd6a32510a089112aab96a8cc12f67481b23ea439f589e74cf0106f28d2ee75"
    },
    {
      "path": "backend/src/learning-core/implementation/tutor-conversation-handler.ts",
      "sha256": "72ee7bd6aad6312da15395c29a6fe6a489dcf23b0ab00912a2394bbc3fb16d13"
    },
    {
      "path": "backend/src/learning-core/implementation/tutor-conversation-knowledge-base-access.ts",
      "sha256": "909d061d7aca5fa2360bf5f2e8f068b30522ff490ccf843201dac8b181b1ab1a"
    },
    {
      "path": "backend/src/learning-core/implementation/validate-ask-command.ts",
      "sha256": "03a4f00997b1efb2239d948a9ac49c60920efbabacbeb57ab79ffc730d4318d3"
    },
    {
      "path": "backend/src/learning-core/implementation/validate-learning-ref-result.ts",
      "sha256": "749480d3cbf445cd9cdbbe028cbb0efd9074e4ed07964be66097d79089f1e150"
    },
    {
      "path": "backend/src/learning-core/implementation/variant-practice-handler.ts",
      "sha256": "cf4c5b5ccbef936ca09cd72871f0c4c53ab9d051c27690f91fb5a888733e53a5"
    },
    {
      "path": "backend/src/learning-core/implementation/whole-paper-batch-projection-composer.ts",
      "sha256": "66713417dcf1cef7799747737e11c9bbd38a408d77925fe124d49c477555ca87"
    },
    {
      "path": "backend/src/learning-core/implementation/whole-paper-batch-safe-result-reducer.ts",
      "sha256": "b20dce4254b8fbb2a851a4a3ff3397a4f4fb7a23970c34e5c4dc304f26d5d671"
    },
    {
      "path": "backend/src/learning-core/implementation/whole-paper-batch-status-aggregator.ts",
      "sha256": "db06329a9427165296713a6123d5898678c3ee7c8e1beaf691306ad5b60e7a0a"
    },
    {
      "path": "backend/src/learning-core/implementation/whole-paper-common-question-reducer.ts",
      "sha256": "830e420bfc08698da5cda4c5e86fafee6aa52185555f395fbde482f2a6b5a343"
    },
    {
      "path": "backend/src/learning-core/implementation/whole-paper-knowledge-point-observation-reducer.ts",
      "sha256": "85884c367051331b8a0675c45f412c83ecc435201c6a1c78509c96ea1ed72225"
    },
    {
      "path": "backend/src/learning-core/implementation/whole-paper-result-amount.ts",
      "sha256": "e6373e1be440158f00533319c06928c8577a812f5fd04470d5dc4057ed048e7f"
    },
    {
      "path": "backend/src/learning-core/implementation/whole-paper-safe-question-snapshot-identity.ts",
      "sha256": "58eeca15867b76f93a689bc5a4d39efbbb59107f71de7bb3aaeea60497215eb1"
    },
    {
      "path": "backend/src/learning-core/insight/adapters/in-memory/in-memory-learner-insight-store.ts",
      "sha256": "132895c64a12bb7f34ead7177183e728dc25c36a0473e3f694ff449310a77fd8"
    },
    {
      "path": "backend/src/learning-core/insight/adapters/nest/learning-evidence-insight-subscriber.ts",
      "sha256": "8c0e9e518a826400c65e20d53b6df7dc3afbc7730946cc84f401eceb6936d240"
    },
    {
      "path": "backend/src/learning-core/insight/adapters/prisma/prisma-learner-insight-store.ts",
      "sha256": "5a613994580c383e2142d1d90ac885ff3f298a76bf77f0a73d247156f499e2ac"
    },
    {
      "path": "backend/src/learning-core/insight/implementation/learner-insight-handler.ts",
      "sha256": "8f7d23ff81e333f006f77a9c0cf957be0a2a0a6bf83d40ffc9ebeb6503744120"
    },
    {
      "path": "backend/src/learning-core/insight/implementation/learner-insight-store.ts",
      "sha256": "eb9d8e27c5b3482b886a9af19b4a9a80a049efbf912879674a79e7cfdc9f2f27"
    },
    {
      "path": "backend/src/learning-core/insight/implementation/reduce-learner-insight.ts",
      "sha256": "7aa35adb9e79053aa77195a70367f1587a5dbba9a0d89480f9b4457293912172"
    },
    {
      "path": "backend/src/learning-core/insight/learner-insight.nest-module.ts",
      "sha256": "8889178634909e573bcdda912184b8cb1d9f37d74faefe633ffddb4a3e4f83d6"
    },
    {
      "path": "backend/src/learning-core/insight/public/v1/index.ts",
      "sha256": "cab3aa0de1fe4f1c05c7884ce5640e8b3bdc8c72cadffd2b31e40799173ace8c"
    },
    {
      "path": "backend/src/learning-core/insight/public/v1/learner-insight.interface.ts",
      "sha256": "0a327fedfe97a646bbe8238e6281671a951f2b66fe8c00270d7bbf8fbc3f4edf"
    },
    {
      "path": "backend/src/learning-core/insight/public/v1/tokens.ts",
      "sha256": "cc7ec78b423dff24086bbb0d3d7c024b858018e90539dff2c9ba31a3c1f8b8af"
    },
    {
      "path": "backend/src/learning-core/intervention/adapters/in-memory/in-memory-parent-task-summary-readers.ts",
      "sha256": "432517eaf2fa521543333ad7c08ae00091b8d4a3145bba72b49e1b6004eb4f95"
    },
    {
      "path": "backend/src/learning-core/intervention/adapters/in-memory/in-memory-spaced-retest-scheduler-processor.ts",
      "sha256": "f6d29397ff0033a2ad6d0c511562ad26cc552a6a8e5ff20db1eeda09999d5a68"
    },
    {
      "path": "backend/src/learning-core/intervention/adapters/in-memory/in-memory-teaching-review-snapshot-source.ts",
      "sha256": "8dad1cc3f5f7d168ad18e2e66f76b3249613c264b24586f5e1387ba626cec1ed"
    },
    {
      "path": "backend/src/learning-core/intervention/adapters/learning-task-scheduler-to-intervention.ts",
      "sha256": "019e425f2b368816bad416e3857d3451bd23abdbff53b8d5138d2a72a4dcc5a4"
    },
    {
      "path": "backend/src/learning-core/intervention/adapters/prisma/prisma-learning-round-task-source-resolver.ts",
      "sha256": "57d4cf59bc94756637f7daae483b820b66145a90e3155aa893923bff09921a5f"
    },
    {
      "path": "backend/src/learning-core/intervention/adapters/prisma/prisma-parent-task-summary-readers.ts",
      "sha256": "4170a650c9a058b18349b8dcd80ea8bd0ab27e17cf9af14a90fd6fd7e2a4e4ee"
    },
    {
      "path": "backend/src/learning-core/intervention/adapters/prisma/prisma-parent-teacher-feedback-notification-reader.ts",
      "sha256": "6df5ea6fd03700f2ab17d1a9629fab208d4565fc2ca2fe72a2234e2546d9ae5a"
    },
    {
      "path": "backend/src/learning-core/intervention/adapters/prisma/prisma-reinforcement-cycle-scheduler-processor.ts",
      "sha256": "a9093cbb74590d6ca85214307619f3f160a06661ddc5829dd6004f54620ed92f"
    },
    {
      "path": "backend/src/learning-core/intervention/adapters/prisma/prisma-spaced-retest-scheduler-processor.ts",
      "sha256": "ae2801f148a2d514cd424b874f2dd724c0d94f544f7fdb5c01da66559c1fb586"
    },
    {
      "path": "backend/src/learning-core/intervention/adapters/prisma/prisma-teaching-review-snapshot-source.ts",
      "sha256": "1991a1b1ad98996d48b2027c67fa1dd171f36935b9aad66ff5c32f7640424cc0"
    },
    {
      "path": "backend/src/learning-core/intervention/implementation/parent-teacher-feedback-notification-reader.ts",
      "sha256": "dc42cbd442893e98e4c2a7f115dbb52bb8b20fea4f8a45d5b5d015f98261840b"
    },
    {
      "path": "backend/src/learning-core/intervention/implementation/task-learning-round-source.ts",
      "sha256": "7bf8d2f3adb68c4d117a7c48ee241a871e1ba7681f40ef059b5fe9a43c9c2ce1"
    },
    {
      "path": "backend/src/learning-core/intervention/implementation/teaching-review-snapshot-source.ts",
      "sha256": "ebe0e8e6966dabdb3ac53241a6245131b5323336db45d698dd0f359f7dec8ef7"
    },
    {
      "path": "backend/src/learning-core/intervention/intervention.nest-module.ts",
      "sha256": "9c1c5b0674c8cd22533576d07e35feba7e38912bdaac017e4404277937ebd371"
    },
    {
      "path": "backend/src/learning-core/intervention/public/v1/index.ts",
      "sha256": "43539074f839f84c2faad9a0b7c79556a4ea99e3cc989917702813f2011f6a37"
    },
    {
      "path": "backend/src/learning-core/intervention/public/v1/parent-task-summary-readers.ts",
      "sha256": "9f80a3a614c092a4906d09e6a339a3f67bdfeb07074505cf011e85995bcdecb1"
    },
    {
      "path": "backend/src/learning-core/journey/adapters/in-memory-learner-course-journey-reader.ts",
      "sha256": "d9318364e9254f665177dc9c797c744f29f7a48b0998c4a8869e08faf8bc3da6"
    },
    {
      "path": "backend/src/learning-core/journey/adapters/prisma-learner-course-journey-reader.ts",
      "sha256": "c4a23474e89aa6f7b113c3760297b5ee9d5ec76013eff83907496c7ec3ae833c"
    },
    {
      "path": "backend/src/learning-core/journey/implementation/learner-course-browse-cursor.ts",
      "sha256": "a4ce905db0812d99c43c5114366df8cd209bcc3a74bf17dc27a3e6497b69c5e7"
    },
    {
      "path": "backend/src/learning-core/journey/implementation/learner-course-goal-source.ts",
      "sha256": "0f1f99807a4bbdc4014facdd55ff9e820a9964d54222a772ba8c730a60fd6c2c"
    },
    {
      "path": "backend/src/learning-core/journey/implementation/learner-course-journey-handler.ts",
      "sha256": "a7357b10b3621755731c5b47ce700b708c012f7de55abfa807bbb03cb6013dc5"
    },
    {
      "path": "backend/src/learning-core/journey/implementation/learner-course-journey-reader.ts",
      "sha256": "517d7976493ffab830cfe3995423b0ee3174f958e48cbab295a0a0dd5fa59c40"
    },
    {
      "path": "backend/src/learning-core/journey/learner-course-journey.nest-module.ts",
      "sha256": "2d11fe7eeb36a99f35d869ec7a09f72b58ac72383ad865aa0189b6a78364629a"
    },
    {
      "path": "backend/src/learning-core/journey/public/v1/index.ts",
      "sha256": "50c978fc347e4a536677b423d9c1262dbccbbe53bf710c2af5954df45e64b63d"
    },
    {
      "path": "backend/src/learning-core/journey/public/v1/learner-course-journey.interface.ts",
      "sha256": "a3ae2eb364cf6264469b07ac0f37111ea59fa0f895572c030cb3aad41f5c95b3"
    },
    {
      "path": "backend/src/learning-core/journey/public/v1/tokens.ts",
      "sha256": "62f25224bcf124d9e7f4c143ee3397c9f050fb4328ae3853e831dd8f6c41d5a8"
    },
    {
      "path": "backend/src/learning-core/learning-asset/learning-asset-cleanup-worker.ts",
      "sha256": "667b4649bce288772d8b98f3db6e10e336db245f93336eaa1b73736395fb680b"
    },
    {
      "path": "backend/src/learning-core/learning-asset/learning-asset-owner.ts",
      "sha256": "a37cbb34e1ef69a8ac5442c2cfa5f1322daf5681c311e351a38c51c5f2957c45"
    },
    {
      "path": "backend/src/learning-core/learning-asset/learning-asset.nest-module.ts",
      "sha256": "29f88e773c8a4eebc274a6a453ba0329cc87bbe4114d54c2e877ed0d48120f24"
    },
    {
      "path": "backend/src/learning-core/learning-asset/paper-intake-asset-owner.ts",
      "sha256": "3db3b9d6d1631cc69cdd6a1db9edc119fc7bfc9d78e51b2017a8202ec8791915"
    },
    {
      "path": "backend/src/learning-core/learning-asset/prisma-learning-asset-store.ts",
      "sha256": "e1f982865f68c033ad196fa0c9f4366df4e4d79b70e501de79bed73aaa443cc4"
    },
    {
      "path": "backend/src/learning-core/learning-asset/private-learning-asset-blob-store.ts",
      "sha256": "ffbb0c8d4af96035c8a298ec1c9392f9c4ba67dc0b523060bcf199240f23947b"
    },
    {
      "path": "backend/src/learning-core/learning-core.nest-module.ts",
      "sha256": "994ffa79751f2684f02b04a824128b9d5056f8badd0c7603d8fe7e40d986e145"
    },
    {
      "path": "backend/src/learning-core/learning-report/adapters/pi-report-client.ts",
      "sha256": "829c75c6bbc6bbc88050f162f5c54e18f52c7385a0387df664c18c875d45bb54"
    },
    {
      "path": "backend/src/learning-core/learning-report/adapters/prisma-report-store.ts",
      "sha256": "56e5b3c920a6317f374333237cd271a1c07d42143fd3e6d9cb6fddc4dbf2557a"
    },
    {
      "path": "backend/src/learning-core/learning-report/adapters/private-report-files.ts",
      "sha256": "2e9d01ae3612a46f1d17abd889dc7b13a42da96e2ba4a5776a0da458e0cf5595"
    },
    {
      "path": "backend/src/learning-core/learning-report/adapters/report-artifact-validator.ts",
      "sha256": "58b1299b3e4ce3868a7cb27b5be83d7b447a5f002cb3d61e5030301bdd033cd6"
    },
    {
      "path": "backend/src/learning-core/learning-report/adapters/report-docx-images.ts",
      "sha256": "1b66eadd3824bd0485de45388321c647bb5c5c50a5ea39d9d05b031197c158c8"
    },
    {
      "path": "backend/src/learning-core/learning-report/adapters/report-docx-writer.ts",
      "sha256": "2bf5aaa56ae89a5672521707599027b2578c9f70112f8b4622b1e9df105ce519"
    },
    {
      "path": "backend/src/learning-core/learning-report/implementation/report-candidate.ts",
      "sha256": "9e74164acd047c944e3932757c7627c89d0319be51d5c7d75fd8e7245b031683"
    },
    {
      "path": "backend/src/learning-core/learning-report/implementation/report-content.ts",
      "sha256": "a9c9d7373a1b562dc25713445ba422dc659c8f7c6e31d28b3217ed4fde564ea3"
    },
    {
      "path": "backend/src/learning-core/learning-report/implementation/report-generator.ts",
      "sha256": "f4ca21b13dc4fe74dff1eaccd6c4bbb4c233e4fd6763f8eec06816cba0023f0b"
    },
    {
      "path": "backend/src/learning-core/learning-report/implementation/report-layout.ts",
      "sha256": "e9a2e49f89614191945ddbbc21e9f83225098b5cd8ab04e4fd734f835d216bf2"
    },
    {
      "path": "backend/src/learning-core/learning-report/implementation/report-lifecycle.ts",
      "sha256": "1cb1c7e09dd116fb09bb990b142f07a391877ef914acf60e74e621cce87af8a0"
    },
    {
      "path": "backend/src/learning-core/learning-report/implementation/report-prompts.ts",
      "sha256": "bf261a98e0097bb21c7c65ee7c44393220d7d726d61aa7858ee3493acb34ed09"
    },
    {
      "path": "backend/src/learning-core/learning-report/implementation/report-service.ts",
      "sha256": "12dacd1be930c07301b8bc0b99d1bc35de20939f4f926c7781a52cb16598ab58"
    },
    {
      "path": "backend/src/learning-core/learning-report/implementation/report-source-reader.ts",
      "sha256": "7c4a2f7d1d45656de8dbec7761d81cb93da7bd3c442cd91a547f3db96da484ab"
    },
    {
      "path": "backend/src/learning-core/learning-report/implementation/report-worker.ts",
      "sha256": "0a3a341d8aeb31bf1711e3dbd8cab519ca96f5e893e75813f8921a927fd406b4"
    },
    {
      "path": "backend/src/learning-core/learning-report/learning-report.nest-module.ts",
      "sha256": "6ba78640e33787bf79c4cf9a9808d9d11bfe55ec8a969d661d60210d98f844af"
    },
    {
      "path": "backend/src/learning-core/learning-report/public/v1/learning-report.interface.ts",
      "sha256": "56b5e8c4acea7140bcc04fc1bf56d5033e575e71b67bc16e0fad084a44a7cb77"
    },
    {
      "path": "backend/src/learning-core/learning-report/public/v1/report-ports.ts",
      "sha256": "26068d1881c8bd0b7a295a4ed29fbb263aeca5af6ac1be42deca7130e30dc08c"
    },
    {
      "path": "backend/src/learning-core/paper-assessment-batch-intake.nest-module.ts",
      "sha256": "074ebf219a386a881ffc1ff4fb34c0cf728e4b61616bef8b53167a226cf4fafb"
    },
    {
      "path": "backend/src/learning-core/paper-assessment-batch-result.nest-module.ts",
      "sha256": "faecaec6dcd685b2d7abfd5df4012aa8d9a8aac885d9de647e8d5760d183d1ee"
    },
    {
      "path": "backend/src/learning-core/paper-assessment-batch.nest-module.ts",
      "sha256": "9b520b20e516e2208c9db35ce40f5ef3405beb7963d8632f698782e3907b6d48"
    },
    {
      "path": "backend/src/learning-core/parent-notification-feed/implementation/parent-notification-feed-handler.ts",
      "sha256": "bfa413c69c6849660e50a34a0f665a13aa529909258953971dcd8210c2ae6887"
    },
    {
      "path": "backend/src/learning-core/parent-notification-feed/parent-notification-feed.nest-module.ts",
      "sha256": "052227e81b1237595cf9a16270017c70b1f22876d9067392c9be5f58e98cae0f"
    },
    {
      "path": "backend/src/learning-core/parent-notification-feed/public/v1/index.ts",
      "sha256": "6421d7b88ce28a2b3a9877936af0daba09aab5a726974556e34c2df7715bfe60"
    },
    {
      "path": "backend/src/learning-core/parent-notification-feed/public/v1/parent-notification-feed.interface.ts",
      "sha256": "a9c2c4dd80962171e8ac6d694dc3ca841385fabefdabe6fe0fc019cfc0a17b38"
    },
    {
      "path": "backend/src/learning-core/parent-task-summary/implementation/parent-task-summary-handler.ts",
      "sha256": "eb13c6859cfb6b73d2da3201a1301757555d00242ee05ff26350210c4e3fa870"
    },
    {
      "path": "backend/src/learning-core/parent-task-summary/implementation/parent-task-summary-notification-reader.ts",
      "sha256": "2ae037ae870cfdbc331087613e90821183c35aeb66e4479701fc63db5bf70071"
    },
    {
      "path": "backend/src/learning-core/parent-task-summary/implementation/parent-task-summary-token-codec.ts",
      "sha256": "e4b62ec728f5fca11d75a2e278cb005d028df5df5befb2a649f0fcd4dc7a28e9"
    },
    {
      "path": "backend/src/learning-core/parent-task-summary/parent-task-summary.nest-module.ts",
      "sha256": "32ed23192f45ae50242ad5655c765fba1584d94c01991b27bdf0688b03c7b96e"
    },
    {
      "path": "backend/src/learning-core/parent-task-summary/public/v1/index.ts",
      "sha256": "0de7298c0b57c8f8d0520640779ad386a34df2c473f5ad13e39439bb2b47a8dc"
    },
    {
      "path": "backend/src/learning-core/parent-task-summary/public/v1/parent-task-summary.interface.ts",
      "sha256": "820ca517b805cb86d2acbd73d1b4c3fd1ad83778afcb5a74122492af4c61462e"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/in-memory-class-teaching-review-automation-cursor-store.ts",
      "sha256": "62d5c06c7177e5d36ec6e93a42a31eab23a13d04b1e1badd827b5c57b190d9e4"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/in-memory-class-teaching-review-job-store.ts",
      "sha256": "824800dabbbaa2d811aa8efc2c82ee5ee5dbced72d67f9744cc8e8451d620dfe"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/in-memory-class-teaching-review-refresh-intent-store.ts",
      "sha256": "2e06665e59f1c318a1499edb26624961745c71e3ff7acbecd27fc6f40479f84a"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/in-memory-class-teaching-review-teacher-notification-store.ts",
      "sha256": "04662b099984195cec14ad5b6834589a845d0bb3d748639863ca550e02118e93"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/in-memory-periodic-summary-store.ts",
      "sha256": "9c2cac6929bbf655f7253d77803277274f8d0c7bed02a16616429df4a5175159"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/in-memory-periodic-summary-student-notification-store.ts",
      "sha256": "61305624f568fed933fdfa5abc6a317e1b9da456d6527a2d193a9cc2c96f7265"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/nest/class-teaching-review-evidence-refresh-subscriber.ts",
      "sha256": "f57de4b150d17302af1701b3fed716cb0251977b1a99317c895fe7790bedbbdf"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/nest/class-teaching-review-teacher-notification-subscriber.ts",
      "sha256": "f3ee90381202d2485b9f6b96126d0ccf2028871ba6678ca655fe856c44bb3af1"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/nest/periodic-learning-summary-pump.ts",
      "sha256": "2852af60048e61d76303a1a8c28df4baf3eaa73ff8f809e15d689ef9b262f3e2"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/nest/periodic-summary-evidence-refresh-subscriber.ts",
      "sha256": "c64b86d0f30ba9c56bd9f3bca05fc59053a5cd39df89cc9748db58022a253ed7"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/nest/periodic-summary-student-notification-subscriber.ts",
      "sha256": "037a261de98ab249ec1bd10842d6b7b584be3188be332e5f7c9d2a26e394043f"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/prisma-class-teaching-review-automation-cursor-store.ts",
      "sha256": "c4e7534822bd5edb97b71c8c36135a6ce62e9dc880a6ab6bbbf13792424b25e3"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/prisma-class-teaching-review-job-store.ts",
      "sha256": "49be30e831666dd700597ecd6c087d7cbdc061543c5adcab511d2349590ead20"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/prisma-class-teaching-review-refresh-intent-store.ts",
      "sha256": "af7dd4cb5d230d7b6f9979a5a9157b03e3e55457e0a1273e4885ce2f069129b5"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/prisma-class-teaching-review-source.ts",
      "sha256": "5124ee444c4bc3076dfe405ab5971e6f8b2d90e4cdc611c86ce3fe313d92658a"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/prisma-class-teaching-review-teacher-notification-store.ts",
      "sha256": "9bc302c2fb716f9f26a11aca20ae1c974e58c5ae71de5b4445c3ec81717587cb"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/prisma-learner-automation-eligibility-source.ts",
      "sha256": "5c43829e901a87c34a987cad2a2a65f299d69c4aecadd73e0e35b6fddd372745"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/prisma-periodic-summary-parent-notification-source.ts",
      "sha256": "62f30667a9fc3add952834a8d40b54b31811942ad3ceabde5a8f5ad71347c05c"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/prisma-periodic-summary-store.ts",
      "sha256": "ff683f6004e37125eb4fc85a680de0c8f4c65839575a572e496c10d63e726b4d"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/adapters/prisma-periodic-summary-student-notification-store.ts",
      "sha256": "4c4e757e414b5ac697d6737dbdcdb3c97a73cf326f115984ab44888528a982b5"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/class-teaching-review-api.ts",
      "sha256": "2a9da83a4d0e0fb5f824eecb02e40458bf59b130feac2d6b10f6cb1e8059d41c"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/class-teaching-review-automation-cursor-store.ts",
      "sha256": "eb2131794ee632b4735547e7eb513f2dc53f9330bdf6bf78eea9377c346315ca"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/class-teaching-review-generated-event.ts",
      "sha256": "9bf3017113ab6640ee361735831c3d78e8a0a5de48b8bd6fa3bd9dcf36949726"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/class-teaching-review-handler.ts",
      "sha256": "5b8c2943cde5e578ca36b9f82db26f2eb6edfea4af9d45fd22b29acaa9ef38fc"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/class-teaching-review-job.ts",
      "sha256": "9cd32fc20651014078cdf66f7f506cec8e90178de6514771c4f43879feac7ddc"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/class-teaching-review-learner-input-source.ts",
      "sha256": "1b8d356ddbe934494ceee6fd92237d9d73bbd426330a4098c8f6e1c7d22e4faf"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/class-teaching-review-mode.ts",
      "sha256": "83cb9e7ca03e49693016c2b35fb4bd3fe4588aaeeb6466c735510813f678c6ee"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/class-teaching-review-reducer.ts",
      "sha256": "ccefc3f49d5ad346267561b80ea2142b0f3ca956c7617d9034f45de9053267ed"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/class-teaching-review-refresh-handler.ts",
      "sha256": "22ffb5436b64c246a9b180991315b2eedf42e2859932e1fe7440353bc4101892"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/class-teaching-review-refresh-intent.ts",
      "sha256": "68e275c5ee9e6ab74deccfacc35e9fe088bcabd9214279fca2a77e18561aae12"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/class-teaching-review-source.ts",
      "sha256": "900c0f22f459ecd53c0f30af6f2f5387df270e0c767029feed5dd74b5ca20c3e"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/class-teaching-review-teacher-notifications.ts",
      "sha256": "c87676000616240ea6366a8f9fdd16df04fe0af1b02b64909b3b276b62a5ad87"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/periodic-learning-summary-handler.ts",
      "sha256": "755fd6b6e91fc7824920cd22f567ae50f30857b256e3707a37a7dd5faecaf2bc"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/periodic-summary-generated-event.ts",
      "sha256": "5ce658a8018424eba7865bcfc5c7150ec289aa1761eb9def752653c62cc1f3b7"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/periodic-summary-parent-notification-reader.ts",
      "sha256": "34266a603b33b0b06c321d17f8135bd38b17378b54fc8a6dbffdcacc8a48f8d7"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/periodic-summary-ports.ts",
      "sha256": "ea87f2d63e6021c9fd1a393ee63dc849ed0920afdf3c88313fe3944b10c70b17"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/periodic-summary-reducer.ts",
      "sha256": "0b7598ab0e5b72cd9365e46d9ffcc5752bf5dbc1df390a7a5d1372abf1187739"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/implementation/periodic-summary-student-notifications.ts",
      "sha256": "255e982066d7828e46bd8e59abe786f22d45115458a0f10064c0c142fe2ec130"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/periodic-learning-summary.nest-module.ts",
      "sha256": "8bb19b81b9b6f5879de05066e3fad3e5988453e3f32969c0ffffa72910794523"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/public/v1/class-teaching-review-api.interface.ts",
      "sha256": "34dcd14b7f2500f48730794c1aa827d50717f355715ad28ffc06fe7ecbf6f972"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/public/v1/class-teaching-review-teacher-notification.interface.ts",
      "sha256": "cde3702dc865d2517e7f4626f107f80f171c0570ab9552b91e89e90f0dff1154"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/public/v1/class-teaching-review.interface.ts",
      "sha256": "10d200a0ed8f345c64e9d50b90d24384a3ef0a970e71a1af790533b3c93822c4"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/public/v1/index.ts",
      "sha256": "588d0f693205db05b15d4c727c1a4ceea253af10e44e9b3831b4edd31cede4cd"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/public/v1/parent-periodic-summary-notification-reader.interface.ts",
      "sha256": "a52108507ece01a7621c470db5079666ab2d0e2da049ba80f1f34e695904741b"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/public/v1/periodic-learning-summary.interface.ts",
      "sha256": "cbd5bee5702581179be35f59fa4687ebba4c38a4ed9e4588b59da0cc348a50bf"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/public/v1/student-periodic-summary-notification.interface.ts",
      "sha256": "0c4267832835e501c5cdfb42d0d93516e791c4f643f1482f2ac4af20b8faf0c4"
    },
    {
      "path": "backend/src/learning-core/periodic-summary/public/v1/tokens.ts",
      "sha256": "82f09811be435f422647cf045e3bf0ce53db64dee945e8eb157fe767a5fecb1f"
    },
    {
      "path": "backend/src/learning-core/plan/adapters/in-memory/in-memory-learning-plan.ts",
      "sha256": "c406acfaf59791acc6cc00ee4ec1b0c54e4c0a20838337f2d0c31c8dcba431c9"
    },
    {
      "path": "backend/src/learning-core/plan/adapters/journey-plan-candidate.ts",
      "sha256": "1b8ed69927c4f36a16e1a1763bf50dd9760557c5671aabd503481f8e76155163"
    },
    {
      "path": "backend/src/learning-core/plan/adapters/nest/guardian-family-agreement-snapshot-janitor.ts",
      "sha256": "3dd0180f0fc709f7390fdd7b200a4c7f6492deb27b88d30e264fa0b079cd7535"
    },
    {
      "path": "backend/src/learning-core/plan/adapters/nest/learning-plan-evidence-subscriber.ts",
      "sha256": "d6ac424e8f756103242507df7739a7488c12328222779c00017f45cb1c5d441b"
    },
    {
      "path": "backend/src/learning-core/plan/adapters/prisma/prisma-insight-plan-candidate.ts",
      "sha256": "ea1ce786def1d9143ce0035eeff33eaf1cbe1ea36d8925a1e65bf18c6f3b8f71"
    },
    {
      "path": "backend/src/learning-core/plan/adapters/prisma/prisma-learning-plan-store.ts",
      "sha256": "0665c0b1f18f0a2e676f241b7606a96ac890a9654fbba89085854dad5f7be9f0"
    },
    {
      "path": "backend/src/learning-core/plan/adapters/prisma/prisma-student-choice-plan-candidate.ts",
      "sha256": "1ae2a5d1cb732dec639a0a2463eaee38591dddcf767759f4bf49fb9180a241e9"
    },
    {
      "path": "backend/src/learning-core/plan/adapters/prisma/prisma-task-plan-candidate.ts",
      "sha256": "b6062056b9b677a05ec7e77771ec87d1991c93e7f8d78e68f071078c24d68b32"
    },
    {
      "path": "backend/src/learning-core/plan/implementation/guardian-family-agreement-cursor.ts",
      "sha256": "6891b11697fe9466ddda38717622157f38b2ff2c51c2f77b9a4f2edf9d778a38"
    },
    {
      "path": "backend/src/learning-core/plan/implementation/guardian-family-agreement-item.ts",
      "sha256": "8ca9bcf8fe17a9c661af12032943ce95d3d6a2efcb389a3d413477e1c53bcbfe"
    },
    {
      "path": "backend/src/learning-core/plan/implementation/learning-calendar-policy-handler.ts",
      "sha256": "a1d587c810b9fd567543aa8ec019b4a6541ec3b2239100e94e86067180422971"
    },
    {
      "path": "backend/src/learning-core/plan/implementation/learning-plan-handler.ts",
      "sha256": "e6a18cee3287c0269a2bd1412fb85d0229ce841893ec3a1f000530c224f7079d"
    },
    {
      "path": "backend/src/learning-core/plan/implementation/learning-plan-ports.ts",
      "sha256": "0260ecc2a0a6aa46748a8eedbaa4e5be73fc5fb5275b3fbca8fe62697adf383d"
    },
    {
      "path": "backend/src/learning-core/plan/implementation/local-learning-date.ts",
      "sha256": "ea2ab3f789109eebece04157796c5e066466529b6124235188ee1c2e174de66b"
    },
    {
      "path": "backend/src/learning-core/plan/implementation/plan-priority.ts",
      "sha256": "456e849063a410e71efc81c730b2eef789125e0c6a7b169197a09ea9fee9ec3b"
    },
    {
      "path": "backend/src/learning-core/plan/learning-calendar-policy.nest-module.ts",
      "sha256": "47be84b6dac58daf86c0d8cd5fb280d7f7113912e16bc21d348c847bc125113a"
    },
    {
      "path": "backend/src/learning-core/plan/learning-plan.nest-module.ts",
      "sha256": "b4a2dfb855d96e3d2813e27f58a0cc917eab0d7ef3fa13d31a48c43da686a9a4"
    },
    {
      "path": "backend/src/learning-core/plan/public/v1/index.ts",
      "sha256": "9b1db90a20d11ad170e15d5bb256e1248e70f7f7e71dae89466489d2924d2963"
    },
    {
      "path": "backend/src/learning-core/plan/public/v1/learning-plan.interface.ts",
      "sha256": "f0f091971190d1ea848a63e27a510ebb8df7febbece0d4877d93a17a0a6184f9"
    },
    {
      "path": "backend/src/learning-core/plan/public/v1/plan-item-action.ts",
      "sha256": "dca70c2840c263c4d8237bddff87f56295175a705a8212ac19e8f80d73bc2695"
    },
    {
      "path": "backend/src/learning-core/plan/public/v1/tokens.ts",
      "sha256": "f5988adcef7fc25000fa24156e623ddf173f0e60b74e6f0302ca2889ebade7a5"
    },
    {
      "path": "backend/src/learning-core/ports/chat-completion.port.ts",
      "sha256": "518e64ddc74cb376dc7172e5c699094265216fd680c802c5c751c3bb896d52dc"
    },
    {
      "path": "backend/src/learning-core/ports/embedding.port.ts",
      "sha256": "0379b13fc3f7cb0a3466fe063076e243b1ee179981f94a906f5049bb685131a8"
    },
    {
      "path": "backend/src/learning-core/ports/speech-synthesis.port.ts",
      "sha256": "df257c90fa1a08bc20d0a7d3da8c552dd55f119f4499c95fc2fdbe022e14b2fd"
    },
    {
      "path": "backend/src/learning-core/ports/voice-transcription.port.ts",
      "sha256": "bc6498fd4857508696a1f5c13f21ec3936e36b5b9c1497d0ccab0d6e8361184c"
    },
    {
      "path": "backend/src/learning-core/progress/adapters/in-memory-learner-course-progress.ts",
      "sha256": "ddac7b7b9115d925ade24c9636ef9f9a74d1f0138b02ca7ae46c237cd4e42787"
    },
    {
      "path": "backend/src/learning-core/progress/adapters/prisma-learner-course-progress-processor.ts",
      "sha256": "74ecc55fd2af307ece48382d4f37dc1dd6a6bcce49d2eb96ab6d371bc7b39af3"
    },
    {
      "path": "backend/src/learning-core/progress/implementation/learner-course-progress-handler.ts",
      "sha256": "46d21fe1539d4ce8ec6ec25f5d5cbc07cd692fb934770ab4b44257a2a9c23c07"
    },
    {
      "path": "backend/src/learning-core/progress/implementation/learner-course-progress-processor.ts",
      "sha256": "ef6ea6d027ca9787a544bdeeb4882b5665dc5ae3e17af1d79dd454e5bcf7a16a"
    },
    {
      "path": "backend/src/learning-core/progress/learner-course-progress.nest-module.ts",
      "sha256": "09e2d56408ac9b271dde6e3ca535648732de22a5b071344a51d5a943a26ae129"
    },
    {
      "path": "backend/src/learning-core/progress/public/v1/index.ts",
      "sha256": "8899b3b39cf6d97d3a83547601064f8addd57262f14f5fbca373168827b840ca"
    },
    {
      "path": "backend/src/learning-core/progress/public/v1/learner-course-progress.interface.ts",
      "sha256": "8fbb207489fa679015e2469050c6a99f1bcddec156c5ca77856bedfcb75270b8"
    },
    {
      "path": "backend/src/learning-core/progress/public/v1/tokens.ts",
      "sha256": "2e79e1f1562c22475855b37c6df7029b164d70910ab1554b73a96e129d14f60e"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/in-memory/in-memory-learning-projection-freshness.ts",
      "sha256": "9d88a2308dc025c99a3ab3562ac0e69bb18959ca41a4ec05c6716c869748fc32"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/nest/learning-evidence-activity-index-subscriber.ts",
      "sha256": "56081608a499cdc19fd9c3159a992a19977b3bfb7e8c1a0cc32990dc4aa9dccd"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/prisma/prisma-guardian-learning-overview-source.ts",
      "sha256": "344198fce3536c13c7f2338a16a71d29ef4f94db869c079e2be13c501768a457"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/prisma/prisma-guardian-practice-report-source.ts",
      "sha256": "b6850f6ff3fb025b1fbdd7f0c27f23c2cf86dee225ed3e9978cb303e60cd0e2d"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/prisma/prisma-guardian-progress-report-source.ts",
      "sha256": "f1cb93909e7fa6fc9a41f353b3252b83358862ebbc91c662f9c58988037d0af7"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/prisma/prisma-guardian-wrong-question-summary-source.ts",
      "sha256": "212b5c3aafa797b07c70c7758e8ea080ae3e2d147aa6974cb4186d766c364da0"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/prisma/prisma-learner-activity-identity-store.ts",
      "sha256": "2634f707a0b9ca8e110f1f58b0163e1cfa68f9f68a8072e0359e615f5fbc6108"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/prisma/prisma-learner-dashboard-source.ts",
      "sha256": "dbb607d84f0636ae9408bd3d9770fa0b52df98a0a4bdf985bc27d3568e011460"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/prisma/prisma-learner-practice-source.ts",
      "sha256": "9eb6b88ec61bd44cf25e70d4e02194dea3d1f4405f00471e31bfd0b0ad06085e"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/prisma/prisma-learner-study-analysis-source.ts",
      "sha256": "391642335d87c67b9b0529f0f24f7f875ba8ed6f007bb03ac17acfe724b087d9"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/prisma/prisma-learner-sync-practice-source.ts",
      "sha256": "bbd9e5a833922faac0cceb258e9f5597d951e372f2727634bedc38c94d832ccd"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/prisma/prisma-learning-projection-freshness.ts",
      "sha256": "2f5b007c2343c2ef048ba27939bdded3acb6cb78aa98510da1d3beb2c240907a"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/prisma/prisma-periodic-learning-summary-source.ts",
      "sha256": "727c2f975eb90de76cb60ee052fc9cbb55b78b0e417ae0fe6a224552bb0ef1d8"
    },
    {
      "path": "backend/src/learning-core/projection/adapters/prisma/prisma-teacher-class-course-progress-source.ts",
      "sha256": "60cba3b548f3e4040f7ae1818b832ed6192b5f89a99846e149dd01ad76e99dc9"
    },
    {
      "path": "backend/src/learning-core/projection/implementation/attention-center-cursor.ts",
      "sha256": "b3d5faf8e6079af52b8eadca0bc71f3a1305559a70846325e4385ba949b8f85d"
    },
    {
      "path": "backend/src/learning-core/projection/implementation/guardian-learning-overview-source.ts",
      "sha256": "c359619f297c126ee2b51689def4d24a168792742f7b675b29d92b6953d77f59"
    },
    {
      "path": "backend/src/learning-core/projection/implementation/guardian-report-period.ts",
      "sha256": "f36c5bc7f77e4e2a1bc58b8699c3bea83374e8f04dcdf2b1c0fe7b3a23917ff0"
    },
    {
      "path": "backend/src/learning-core/projection/implementation/guardian-wrong-question-summary-source.ts",
      "sha256": "b84fd5b5239c6309fff54d8d5c36dd780344065bcddb93bb623b7559529784c5"
    },
    {
      "path": "backend/src/learning-core/projection/implementation/learner-activity-timeline-source.ts",
      "sha256": "4ba57acc0ff0f576421244881cca8fd9505e4ce69b30688d3ab264232e5682b2"
    },
    {
      "path": "backend/src/learning-core/projection/implementation/learner-dashboard-source.ts",
      "sha256": "5c2df96368f0dd0851ea1562ba9bce0b4436d2d234aa3e184e3299edfca1e0b4"
    },
    {
      "path": "backend/src/learning-core/projection/implementation/learner-practice-source.ts",
      "sha256": "4ce8d490c6470f7bb729588b35060f9915518cc77e3a66e9f05c6e9a6c802447"
    },
    {
      "path": "backend/src/learning-core/projection/implementation/learner-study-analysis-source.ts",
      "sha256": "a207ff3fdf3a3053e4bb8580ec6c08cf26fd5bb01b0e9b0beb9407ffaf2940ca"
    },
    {
      "path": "backend/src/learning-core/projection/implementation/learner-sync-practice-source.ts",
      "sha256": "70330f9eb04b65d90a175bbdf567aec3ebe370c6c884faddb3cb32e0f4b79cb1"
    },
    {
      "path": "backend/src/learning-core/projection/implementation/learning-projection-freshness.ts",
      "sha256": "0891e0157af57f4564c8d9fbc105149dac3d048398db1a8016755cf29993683d"
    },
    {
      "path": "backend/src/learning-core/projection/implementation/learning-projection-handler.ts",
      "sha256": "be8a81d29c12031bb71ee7221e98c5289bdd0e67c4bbfc260ce89ce5df8a761f"
    },
    {
      "path": "backend/src/learning-core/projection/implementation/periodic-learning-summary-source.ts",
      "sha256": "24f1e564b9f0df277a7758667f05e3f4b447c28ca96b479a74454c0c93ae1d40"
    },
    {
      "path": "backend/src/learning-core/projection/implementation/teacher-class-course-progress-source.ts",
      "sha256": "8b3dec61844ddf800d32138bcde66ec880c2255b7389e71f0ea6b7ca40f4af33"
    },
    {
      "path": "backend/src/learning-core/projection/learning-projection.nest-module.ts",
      "sha256": "756c93e1ba4bb71a729664eaba46de05491ee0cec7c4196c3751b63d31e349f1"
    },
    {
      "path": "backend/src/learning-core/projection/public/v1/guardian-practice-report.ts",
      "sha256": "ac2207fb15bf02ec1fa3d75dee43508dbb026f5dda854cb771cd5e6a84332da4"
    },
    {
      "path": "backend/src/learning-core/projection/public/v1/guardian-progress-report.ts",
      "sha256": "e57fce511356956706bc79bea22a8b6bc3d60dc802a12f56b96b90688b9121d3"
    },
    {
      "path": "backend/src/learning-core/projection/public/v1/guardian-wrong-question-summary-projection.ts",
      "sha256": "eae30ff95950a7a2639c6e7f4fc622568796e0feef99ae564a4a3e70df4ff075"
    },
    {
      "path": "backend/src/learning-core/projection/public/v1/index.ts",
      "sha256": "cbaf19754653110c53b15fbcd4cd8286bc17c934b784c30dcf8fddb45f7f1d7f"
    },
    {
      "path": "backend/src/learning-core/projection/public/v1/learner-dashboard-projection.ts",
      "sha256": "7370cdbe27f80627318072025a774acebd8ec0830ec6ceb955d0c775017d744b"
    },
    {
      "path": "backend/src/learning-core/projection/public/v1/learner-practice-projection.ts",
      "sha256": "749742d6f3e6c9e9243d3be84f9ef5dff9c455b9e8034912578e711be821db47"
    },
    {
      "path": "backend/src/learning-core/projection/public/v1/learner-study-analysis-projection.ts",
      "sha256": "dabd8f552b717f76ce9855a8e7dd3e77616c94e3003161ddc7c33c7b06540c6e"
    },
    {
      "path": "backend/src/learning-core/projection/public/v1/learner-sync-practice-projection.ts",
      "sha256": "91aca4e1467904f6c7e905d8e8ca0c290625109b0d6c32b00cb65f221e615ed6"
    },
    {
      "path": "backend/src/learning-core/projection/public/v1/learning-projection.interface.ts",
      "sha256": "419bd66d61003eb8d363c2938c2d0e410c230c5b0c8a10f183c1a2712409b9e5"
    },
    {
      "path": "backend/src/learning-core/projection/public/v1/tokens.ts",
      "sha256": "05e853b317fb879b5dabdd2a1b57d0291b35a6b8cf50f718d32ccfd5ac0f73d2"
    },
    {
      "path": "backend/src/learning-core/public/tokens.ts",
      "sha256": "6814656305847c374fccfb8afb5a4a5e714c63381e5bbee3b4dde734a00b51c3"
    },
    {
      "path": "backend/src/learning-core/public/v1/errors.ts",
      "sha256": "52d38538a82cf54d810ce91bdac023aac3e625072097d98767ff58430b679fac"
    },
    {
      "path": "backend/src/learning-core/public/v1/index.ts",
      "sha256": "62b6fdd5f35d9ce6fb7460eff487b75fd970563cd50c29814c3c5340a4833bcc"
    },
    {
      "path": "backend/src/learning-core/public/v1/intervention.interface.ts",
      "sha256": "8d65fe44b22d59bdfa5f7773c1ec9af9908f3afefbb40a14a3b3bec5b890f59c"
    },
    {
      "path": "backend/src/learning-core/public/v1/learning-projects.ts",
      "sha256": "45351263f7fd39ccb70da9ad037c807d3f347b2f167140b5a218c88dbe1e686a"
    },
    {
      "path": "backend/src/learning-core/public/v1/learning-unit.interface.ts",
      "sha256": "76d06304faef2e996171440e3c61d5cb773e45362da7fdb439325e4c016662e7"
    },
    {
      "path": "backend/src/learning-core/reviewed-whole-paper.nest-module.ts",
      "sha256": "3c95469cdc996e95789f9204c651fd3cc3f4c77112319f4dc37f04fb9c1ea22d"
    },
    {
      "path": "backend/src/learning-core/round/adapters/prisma-learning-round-store.ts",
      "sha256": "6d1cfda0b8e5d6fe668c048fdc9940ae52c24862a5104d653607eabe24d9d279"
    },
    {
      "path": "backend/src/learning-core/round/implementation/coaching-policy.ts",
      "sha256": "eb1636c200cacb4532cd643ea2bf93cd463b4e2a5ecf3202550134e41cd7fb0f"
    },
    {
      "path": "backend/src/learning-core/round/implementation/goal-topic-matcher.ts",
      "sha256": "73585feed8306ffdc27e2941b51b0401815dabd3a83f48671e2d08e834f86285"
    },
    {
      "path": "backend/src/learning-core/round/implementation/learning-round-handler.ts",
      "sha256": "e2b10ce92f116e7bbf81f4084b18120f7b4014ef8f5821bd2d3ff2f4b8499d29"
    },
    {
      "path": "backend/src/learning-core/round/implementation/learning-round-stream-journal.ts",
      "sha256": "1aad4cd17c2762537f45b13edc534e4e4bfe8294acaabda81a7871b9b69630db"
    },
    {
      "path": "backend/src/learning-core/round/implementation/learning-round-stream-participant.ts",
      "sha256": "4b0ab834469dfba7f50ed51e04f1798f4d3d9097978086371a88ee22b439815d"
    },
    {
      "path": "backend/src/learning-core/round/learning-round.nest-module.ts",
      "sha256": "8b1cf4c594d6b7243f51b67a0b3bc7ef466950d1068013bb9df9ddeb92475bee"
    },
    {
      "path": "backend/src/learning-core/teacher-task/adapters/prisma-task-learning-context-resolver.ts",
      "sha256": "8735957b386d146604660217c74877bdc30c57b9a938caaab95054087ef85987"
    },
    {
      "path": "backend/src/learning-core/teacher-task/adapters/prisma-teacher-task-content-scope-validator.ts",
      "sha256": "76b5a30ffd4417f6fe0576584f7a66254f082954dab2d658ce5494d069f9033d"
    },
    {
      "path": "backend/src/learning-core/teacher-task/adapters/prisma-teacher-task-question-preview-store.ts",
      "sha256": "ea332ec5f85f58d603f43274d3b2d3944dfa76913e2733525e377505b238e77d"
    },
    {
      "path": "backend/src/learning-core/teacher-task/adapters/prisma-teacher-task-store.ts",
      "sha256": "d26a81f51d93897386b71ea6801067c37fab02d654353db46d0324a418ec9505"
    },
    {
      "path": "backend/src/learning-core/teacher-task/adapters/prisma-teacher-task-v2-processor.ts",
      "sha256": "75f3da3a2c5b97c79889743cb7282ae5daa57d7dd65901a1f551b6d2e5f18ebe"
    },
    {
      "path": "backend/src/learning-core/teacher-task/follow-up/in-memory-teacher-task-follow-up-engine.ts",
      "sha256": "de6835954987abfa464930743082f4bfb606703fef07f1be90e6eced533590fe"
    },
    {
      "path": "backend/src/learning-core/teacher-task/follow-up/prisma-teacher-task-follow-up-command-adapter.ts",
      "sha256": "c3ca4eb80777ac0c6a31bed769796b7ee3c9a9fb761e25362108ff8ca128b6bf"
    },
    {
      "path": "backend/src/learning-core/teacher-task/follow-up/teacher-task-follow-up-engine.ts",
      "sha256": "e3f5f5c60e94d62eed6e707f06ef1bb59b89cf2a89db8cd59e77f0ef3827357d"
    },
    {
      "path": "backend/src/learning-core/teacher-task/follow-up/teacher-task-follow-up-events-bridge.ts",
      "sha256": "429fe85556e7ab5e06506cb01201c8527bdfaf5fe7cd9976e01fcf7af5078324"
    },
    {
      "path": "backend/src/learning-core/teacher-task/implementation/teacher-intervention-v2-mode.ts",
      "sha256": "f9c146f593aed18bb47c5f0e36a90cd05fb914547e22d50a5319cbfd9f380b53"
    },
    {
      "path": "backend/src/learning-core/teacher-task/implementation/teacher-task-assignment-handler.ts",
      "sha256": "7e9bb5a99ce92746cd0cb502dedd3b3c73b13fec407eb373ff1f0ed7d0da4e21"
    },
    {
      "path": "backend/src/learning-core/teacher-task/implementation/teacher-task-capability-policy.ts",
      "sha256": "652ff5840353ae85b59b8d96b83ef27821cc64b2391d9d6ed7fbff219855dac9"
    },
    {
      "path": "backend/src/learning-core/teacher-task/implementation/teacher-task-publication-context.ts",
      "sha256": "6b9abfbd5fe97502b5d553f97f199e3927dd6df2f4f80db98cba3cf7c7852b5c"
    },
    {
      "path": "backend/src/learning-core/teacher-task/implementation/teacher-task-questions-handler.ts",
      "sha256": "33af4d0ad558002d86d9914fa95acba14f04d3fca6ff129d32cc2d1590ce8e53"
    },
    {
      "path": "backend/src/learning-core/teacher-task/public/v1/teacher-task-questions.ts",
      "sha256": "10f10e3df7c8780cdad217079fb6ddc16a2fc2f2bf53c490177859b85f90d039"
    },
    {
      "path": "backend/src/learning-core/teacher-task/teacher-task-questions.nest-module.ts",
      "sha256": "37c1c2c970e155bf1230a26e7b4f61520601aceb2a7371f3cb7346e70aa119e0"
    },
    {
      "path": "backend/src/learning-core/tutor-answer-identity.nest-module.ts",
      "sha256": "e93fe1dfa85eebd2aa887674ab2ce5d89306bb69f75e3dd4973ac5d8632a1c0e"
    },
    {
      "path": "backend/src/learning-core/tutor-quality/adapters/prisma-tutor-quality-feedback-store.ts",
      "sha256": "ff04459b627a7dc59e3464ae35563652cabb034c76d0b189bea42886a9101ac6"
    },
    {
      "path": "backend/src/learning-core/tutor-quality/adapters/tutor-quality-feedback-v2-compatibility.ts",
      "sha256": "c7750f1aa3003efe9bd0418575565b4e2d11fdf90f36441473808968ff6fe6cf"
    },
    {
      "path": "backend/src/learning-core/tutor-quality/implementation/tutor-feedback-review-access-policy.ts",
      "sha256": "95e26695bee21dfcb2d96dc5a5e647dae85b06ea164b529cafa4df8b1a6c5c8a"
    },
    {
      "path": "backend/src/learning-core/tutor-quality/implementation/tutor-quality-feedback-deletion-participant.ts",
      "sha256": "85e7fdd1b08502512fc088a4f05248f79e64c1d6f9172fe2b29a1846a639db0e"
    },
    {
      "path": "backend/src/learning-core/tutor-quality/implementation/tutor-quality-feedback-handler.ts",
      "sha256": "9bb01a6d78accbd9a378e0a061cf61dee109cbe16b5f6f814d10463c72e3d65d"
    },
    {
      "path": "backend/src/learning-core/tutor-quality/implementation/tutor-quality-feedback-sanitized-payload.ts",
      "sha256": "8fe89a618ff634a2b683573599c20a4d1f8e46c760e9179498c22c66f1e71aa9"
    },
    {
      "path": "backend/src/learning-core/tutor-quality/implementation/tutor-quality-feedback-snapshot-sanitizer.ts",
      "sha256": "67b071a2bfd63fdf890dfc319c96b21ff88fac1deb9bad3b7010108f4759512e"
    },
    {
      "path": "backend/src/learning-core/tutor-quality/implementation/tutor-quality-feedback-state-machine.ts",
      "sha256": "562ef0df25d07712ff2f4986db6dc5642ccab171fae3c9e35dd61c0b790c60d5"
    },
    {
      "path": "backend/src/learning-core/tutor-quality/public/tokens.ts",
      "sha256": "d2015fae7f4a8c8021c82f79793bdf255b54f4f3316cb12677d5581fc11712ef"
    },
    {
      "path": "backend/src/learning-core/tutor-quality/public/v1/index.ts",
      "sha256": "3a65112329f70329805b9fd8ebfc84c9bdc19d1034c953822fd143086881aa8a"
    },
    {
      "path": "backend/src/learning-core/tutor-quality/public/v1/tutor-quality-feedback.interface.ts",
      "sha256": "d07d29bc26a8f4487ea3dbd8399de4e80fae2acbc9a4b2f3722dc2b22254a901"
    },
    {
      "path": "backend/src/learning-core/tutor-quality/tutor-quality-feedback.nest-module.ts",
      "sha256": "94b627709adaff79bc6d860c469e8a4701a69615c7e224941a302aeae0180571"
    },
    {
      "path": "backend/src/learning-runtime/learning-runtime.nest-module.ts",
      "sha256": "858d30c371955d9e34d7bd21823b96686ec1e32ac85c1a045978dab04d26b52c"
    },
    {
      "path": "backend/src/learning-runtime/tools/backfill-wrong-question-ai-tags.ts",
      "sha256": "26a0265164f216d11caca7dc6290e00721c4ea815698a16c7fada4a4bbceaadb"
    },
    {
      "path": "backend/src/main.ts",
      "sha256": "9fd641b523753a0979440783947600c1dfc1fe440ef5d0f2f6e401d30f00853e"
    },
    {
      "path": "backend/src/mcp/mcp-business-data.service.ts",
      "sha256": "e2ea8d7086f8fd2be21dc61d3abe17b357d6002b8b4bfc339b1af0433565ba14"
    },
    {
      "path": "backend/src/mcp/mcp.module.ts",
      "sha256": "d7b98ac9e5a856389df9a44e100cf5532f1c6a05d8063f31fae8e0a5cb7e22c2"
    },
    {
      "path": "backend/src/ocr/ocr-pages.util.ts",
      "sha256": "d51ec696d38f247a9f0787beea6b3acab47b4af6e5218dbd51d242cbef06a5b8"
    },
    {
      "path": "backend/src/ocr/ocr.module.ts",
      "sha256": "2e0cd1b9e9f6447ca46500b75efb717005238dbbf17449a4ef57214575f4645a"
    },
    {
      "path": "backend/src/ocr/ocr.service.ts",
      "sha256": "702100c6f1ce2af3405f3311771af56720f37b0a14f0bc5d7400919721d1c434"
    },
    {
      "path": "backend/src/outline/golden-outline-candidate.ts",
      "sha256": "54a11b2ae77c10b6840109ff5399ae50b281dadc08d0023bbefd95a76c547994"
    },
    {
      "path": "backend/src/outline/golden-outline-validation.ts",
      "sha256": "bb85118a9ab3b8d598d58ec400fa5a24648a7cf4ccf45eb64d5d36cade8efd44"
    },
    {
      "path": "backend/src/outline/outline.module.ts",
      "sha256": "d3ac14c44fcb03bd905f708aaffd0abca134a2eb31185c6ca290299d173917f6"
    },
    {
      "path": "backend/src/outline/outline.service.ts",
      "sha256": "7dfee964b7b18cd7dd9bf7fc9aa67a93ad53121a1e4c7456d78cdd774be465dd"
    },
    {
      "path": "backend/src/parent/dto/parent-collaboration-reminder.dto.ts",
      "sha256": "84844111d37798886f17fb2d2a8e1920673b3080b73cd85df6adc4b1ebf3f9ae"
    },
    {
      "path": "backend/src/parent/dto/parent-notification-feed.dto.ts",
      "sha256": "fc4481d7cf2a34d9d9fd24c156176ef2f979e507e8bdff5860f9f872061a931a"
    },
    {
      "path": "backend/src/parent/parent-collaboration-reminder.controller.ts",
      "sha256": "0134b0c13a45f7ee831d02bf36a8cde2e7634601b21555afd3f9775ba69097fe"
    },
    {
      "path": "backend/src/parent/parent-guardian-relation-management.controller.ts",
      "sha256": "2aaa3a197a6813d95d37a9ccdbbc2415979f05a466b5b1879fea4906ee4cce8e"
    },
    {
      "path": "backend/src/parent/parent-learning-projection.controller.ts",
      "sha256": "cdb0b774614a8eae92d67781eb9cf440c89869e4bd98684ad76db7490707bd14"
    },
    {
      "path": "backend/src/parent/parent-learning-projection.nest-module.ts",
      "sha256": "20c9dd7e865c1b92b83b8cdd5e74ee8821f215fecb87a05cfda89afc6c7d7985"
    },
    {
      "path": "backend/src/parent/parent-notification-feed.controller.ts",
      "sha256": "7572b9b42cc2ddac67f49020f88acef95d19ee336b5409128a3c25f5737e3059"
    },
    {
      "path": "backend/src/parent/parent-report.controller.ts",
      "sha256": "debf029fcacc058919f699f7ab56918210e34a6cc093d9a0226e685fb9e0e45e"
    },
    {
      "path": "backend/src/parent/parent-self-account.controller.ts",
      "sha256": "7a2096610eefb5ae11de622310019d0cf7be06f73a9f1f7ab575cb01e41bb066"
    },
    {
      "path": "backend/src/parent/parent-task-summary.controller.ts",
      "sha256": "91a184beaab6b3cda1fcd059763f41a925d9bfc0d9435c6d5531f091d6439328"
    },
    {
      "path": "backend/src/parent/parent-teacher-task-history.controller.ts",
      "sha256": "e6bae70eeac946cec4756f80c25d51c38ea491e61ee76c07225c8acef792bef5"
    },
    {
      "path": "backend/src/permissions/permissions.controller.ts",
      "sha256": "98af6fa97a9334fc7bd72e94156d27e3f1237c1e5b842de02347e3896624eb23"
    },
    {
      "path": "backend/src/permissions/permissions.module.ts",
      "sha256": "7a581752bc04b0a7df1ef1287d5c477f3f6a2cdcae32c6a32eb02d2f62ebfe3b"
    },
    {
      "path": "backend/src/permissions/permissions.service.ts",
      "sha256": "b1e3f339b0a1b2630b939004f4cc53e7edcdcfe458fc2d8cba3c28da288cf6c5"
    },
    {
      "path": "backend/src/product-analytics/product-analytics.metrics.ts",
      "sha256": "a3970437cd2ef74f57e272179389ef84943e930912a72d2052808bd455017d93"
    },
    {
      "path": "backend/src/product-analytics/product-analytics.module.ts",
      "sha256": "1e43a28ba02ac78ffb46a43b3707b56909f96b425c8f16ac2690fc11771af11d"
    },
    {
      "path": "backend/src/product-analytics/product-analytics.service.ts",
      "sha256": "d0020b3d14944afe86ff8e6fb34322d7ad39bbfcd5f882c1e9e603df5ffb3aa6"
    },
    {
      "path": "backend/src/projects/dto/project.dto.ts",
      "sha256": "ac82a1d1754c894ef05b1a7fc4c02bc9fd4acd18d738b50cfd272aa0b37f4e43"
    },
    {
      "path": "backend/src/projects/projects.controller.ts",
      "sha256": "598b130f43495e748b915e3f77a1f689ae40f739c568ee12cdcbefa59e6a713c"
    },
    {
      "path": "backend/src/projects/projects.module.ts",
      "sha256": "bb41bac25d74bd8c2adb2a986c5b6fc824585e4f3f79c5bb0a380efdc26d1ca1"
    },
    {
      "path": "backend/src/projects/projects.service.ts",
      "sha256": "e5dce26ba7185dbf2c281d5c0daf89ad3f80d4294744d9ceee1cc358829b914e"
    },
    {
      "path": "backend/src/prompt-admin/dto/prompt.dto.ts",
      "sha256": "898132f5be16fd3319edc0ccad9472b42947d5ceef422b0edad959728e8788ea"
    },
    {
      "path": "backend/src/prompt-admin/prompt-admin.controller.ts",
      "sha256": "d57f23e16e53b3ce460405e6c71fcd86fb96649dd44208c23eb016bb337a78e7"
    },
    {
      "path": "backend/src/prompt-admin/prompt-admin.module.ts",
      "sha256": "0af111d1690d56e1da45af25ba0096ed8827b95016075beca924aaaa35319d34"
    },
    {
      "path": "backend/src/prompt-admin/prompt-admin.service.ts",
      "sha256": "031e6b6970aeee606c73160cab700062c966d99a5024bc778f083e9252db4a2b"
    },
    {
      "path": "backend/src/prompt-admin/public.ts",
      "sha256": "c614d99cc01ac360884b28eeae70dadfc51a49a9ac9359008a816cea607a2717"
    },
    {
      "path": "backend/src/rag/ai-coach-answer-context.ts",
      "sha256": "ebda4aa8853ba7329afc08c440c0ac4ce70fc2f0063e742e374d7a211f245ec2"
    },
    {
      "path": "backend/src/rag/ai-learning-coach.prompt.ts",
      "sha256": "565eee42200b457ae91fb4b9f812903402e70dac7274123ac4d6107d50e68ee8"
    },
    {
      "path": "backend/src/rag/coach-answer-feedback.ts",
      "sha256": "66a6e19c28d897532c488d5104bb7ce68687ef30051d436b3867d14072aedbb1"
    },
    {
      "path": "backend/src/rag/conversation-context.ts",
      "sha256": "2587e7ee60b4e72160fa0a3d5952e12ab307792b350ed38b0e1dc56322f203f5"
    },
    {
      "path": "backend/src/rag/embedding.service.ts",
      "sha256": "d8da9f8d229e7912a4f25ab84a4a569d5e93c51f88dab077d00c840115ee561d"
    },
    {
      "path": "backend/src/rag/llm.service.ts",
      "sha256": "3377a5dca13460687d2f2ab3ddcb039f7ef96de08a9b68f5d0faf9caaebb4840"
    },
    {
      "path": "backend/src/rag/rag.module.ts",
      "sha256": "479527fc6beff413cce52f5f8072350d3b9057dec1fc34dcf40809f498954d3f"
    },
    {
      "path": "backend/src/rag/retrieval.service.ts",
      "sha256": "d2f53ad84052e4a91c81745fa5682526f9f01aa3587681e95da36750da1248e6"
    },
    {
      "path": "backend/src/rag/source-citation.service.ts",
      "sha256": "48bad2a25c35b6a9bda8f498a61d06ff01f092a46cae5a5ebf4fb90b37664d69"
    },
    {
      "path": "backend/src/rag/teaching-presentation.prompt.ts",
      "sha256": "2bda865d6f2fa71dc19fcc843cec61f5e438f3b924b64d0420f03119b4e66551"
    },
    {
      "path": "backend/src/rag/voice-transcription.nest-module.ts",
      "sha256": "dd23a075442c8747b2ace039490bc621471afdecff70d4b82d36fe077454fa5b"
    },
    {
      "path": "backend/src/roles/dto/create-role.dto.ts",
      "sha256": "35941ddfeeae6be82e5e4d644702dc76b23d157d04033584013742f68e3f346b"
    },
    {
      "path": "backend/src/roles/roles.controller.ts",
      "sha256": "0a278aff0869d149b826c779a2b7b59d1bd4d6a256767ba60d405dc70641abbd"
    },
    {
      "path": "backend/src/roles/roles.module.ts",
      "sha256": "568e6af27e0b376d7896e8e41c50bf25a7c604e78011a339a54dfb743a70ecde"
    },
    {
      "path": "backend/src/roles/roles.service.ts",
      "sha256": "469463e55dce963a27ff929d030dfc7328b9bab78a359ae45f6d8b754fd06efc"
    },
    {
      "path": "backend/src/student-v2/content-supply-compatibility.ts",
      "sha256": "c7dda06a01ea4cdc9786608f4e91c945902ce700a8e70b1a5ea4a379973fa002"
    },
    {
      "path": "backend/src/student-v2/dto/student-v2.dto.ts",
      "sha256": "988a8176a20bb3b83b9053e8290f36677f33b7b6b04a576eaf43479ec2ddd8d6"
    },
    {
      "path": "backend/src/student-v2/student-v2.controller.ts",
      "sha256": "b556f782ff92464eaf62df47905dae33a0d7fe0549b686d07389c4975660aa7b"
    },
    {
      "path": "backend/src/student-v2/student-v2.module.ts",
      "sha256": "a4222d809c0f80d6ef3941f8f17f7ab6ab8f28c718ec9fcbff14d1f30ca0a419"
    },
    {
      "path": "backend/src/student-v2/student-v2.service.ts",
      "sha256": "ec4faebafefcb912da9ad337c1b48958ad4e3e71620e4c4243f53db3ce7e9db7"
    },
    {
      "path": "backend/src/student/ai-coach-client-latency.ts",
      "sha256": "de8345e5c5fd38d3e36a6095010b0c61147b477e5b29408baf2953e58b8bea64"
    },
    {
      "path": "backend/src/student/animation/english-unit1-catalog.ts",
      "sha256": "b6a0db78663bb01335455b29c325f23f6b4cf147a8724d572555cf492e81c97e"
    },
    {
      "path": "backend/src/student/animation/lesson-animation-progress.ts",
      "sha256": "241219670208bc8463e79d65e4cdc12de9e43008644876e9fecd17f3abd6dd01"
    },
    {
      "path": "backend/src/student/animation/lesson-animation.types.ts",
      "sha256": "c6a79b77d97c2fdadd019f0837b379f2c6a4b4b3001d864e935855d75bf83dae"
    },
    {
      "path": "backend/src/student/dto/chat-session.dto.ts",
      "sha256": "eca4c6d504d2653cb5d02858bb7067ec6ee4256b58803d7c1b090fedc8bd884e"
    },
    {
      "path": "backend/src/student/dto/learning-round.dto.ts",
      "sha256": "88ffcbe21ff3b96800bf27de87d05a073d16e880f1dc44c1ef26b1fc1b59f9da"
    },
    {
      "path": "backend/src/student/dto/periodic-learning-summary.dto.ts",
      "sha256": "9de7db04f431e0147b94dca4ad8eabe1407e8cbba0c3ecf1198299feffdc0f03"
    },
    {
      "path": "backend/src/student/dto/periodic-summary-student-notification.dto.ts",
      "sha256": "5650b5191f6461af91b28fdaac4d8b69c44dd8bce509e04334730d761cfafbbd"
    },
    {
      "path": "backend/src/student/dto/student-collaboration-reminder.dto.ts",
      "sha256": "1c652a8c4d9fcdae44561ce4cac2ed6678becdabdaf367ed3330f60cceb84359"
    },
    {
      "path": "backend/src/student/notebooks/student-notebooks.controller.ts",
      "sha256": "b9eb5441a80221ce49373a3513dc8465bb6f01528367efe27adf6d5b4d5ed586"
    },
    {
      "path": "backend/src/student/notebooks/student-notebooks.service.ts",
      "sha256": "1e88954e3ae0d94201b3b38d9197dbbf64a8b133c758b7806ebb01dcbac72310"
    },
    {
      "path": "backend/src/student/photo-study/photo-coaching.controller.ts",
      "sha256": "11d52410d5640e8e79e96b0548fe65cfcea26a5089cd6edd462b41417c3fa8d0"
    },
    {
      "path": "backend/src/student/photo-study/photo-collection.service.ts",
      "sha256": "df956867f3d99bc47dfc1ea8978d038f20d5623045ec2e9569a1f887f40d4bec"
    },
    {
      "path": "backend/src/student/photo-study/photo-recognition.service.ts",
      "sha256": "45796b1a851ad588d7f8d543acde5af22ec80b81384353e33a4771b812e48c9b"
    },
    {
      "path": "backend/src/student/photo-study/photo-reference.service.ts",
      "sha256": "05ef3211e01f81dbd12a3ddf114eb1cebb54fb8d20cd9fcfef590026a4aba09a"
    },
    {
      "path": "backend/src/student/photo-study/photo-regions.ts",
      "sha256": "8fc3d63ad59177bf5f7f5c46ebf6d70b7ae1e4d0f994800ee9d4526c7ebbeb77"
    },
    {
      "path": "backend/src/student/photo-study/photo-study.controller.ts",
      "sha256": "06085c3e6ac7ffceea4cf08b0bf1e95d7901f21487c3fedf857a8df6f1850e7b"
    },
    {
      "path": "backend/src/student/photo-study/photo-study.service.ts",
      "sha256": "75ce18782bfd0d20115a0c3ddbe583c02fd50ec0b1c3087947ec10169a187b96"
    },
    {
      "path": "backend/src/student/photo-study/photo-study.types.ts",
      "sha256": "0789a6798e24017aed8351d3d66b10fcb1701a085466373c8fe992dab696e9b6"
    },
    {
      "path": "backend/src/student/question-coaching/prisma-question-coaching.store.ts",
      "sha256": "354975b0bd49de6ec8dbfdbb29215bc28dab126aba5078cd416521e87c211c12"
    },
    {
      "path": "backend/src/student/question-coaching/question-coaching.service.ts",
      "sha256": "2d7c186e5668ec1b808c5308f7611ec2be04f716b4f42542210f4e8feb9834d8"
    },
    {
      "path": "backend/src/student/question-coaching/question-coaching.store.ts",
      "sha256": "38c7e8c919870758141607125c41be38c8563d2ef813ac9de495938154cba895"
    },
    {
      "path": "backend/src/student/read-aloud-audio-store.ts",
      "sha256": "225d2631d2fb0128270fc3c9939f3b17c4fa50c5b8c4437d7c522ba4d03c54b2"
    },
    {
      "path": "backend/src/student/source-file-integrity.ts",
      "sha256": "e297d350c380bd20a46a0ad857e841b58d9c23c152299e2f595e9305a326d5d3"
    },
    {
      "path": "backend/src/student/source-file-ticket.service.ts",
      "sha256": "6c1ece004ed78e08b0559e4f677ca81c68a6a837a90468d14766c04d13781b4c"
    },
    {
      "path": "backend/src/student/student-attention-center.controller.ts",
      "sha256": "6b6cf7c8aff3706bf4bee62cdc8b85fbbdedf4c6b21f6c0e15bec58f1dc67f89"
    },
    {
      "path": "backend/src/student/student-chat-session.service.ts",
      "sha256": "e5e64bed607f1cc7a5fcd6b15c7f54270b36c73636ebfa4acc3c5eee2b548755"
    },
    {
      "path": "backend/src/student/student-collaboration-reminder.controller.ts",
      "sha256": "71bcec47f0e7c9dc778a9d5b19c8db5474226ae288e565fe85c68226b282f0e0"
    },
    {
      "path": "backend/src/student/student-course-coach.controller.ts",
      "sha256": "f301725950e82f3f76d03ec612ff55a533cef8265eb69c91043af70a1d9276bf"
    },
    {
      "path": "backend/src/student/student-course-journey.controller.ts",
      "sha256": "b26b2a36b1ba1d64963c4b18753d9979b23abbf446a194cf562e2a80741a437b"
    },
    {
      "path": "backend/src/student/student-course-progress.controller.ts",
      "sha256": "b09bd93ace29e63fe8ad5c5da14c09ea7943b6beef3908c047d933e87921cb81"
    },
    {
      "path": "backend/src/student/student-greeting.ts",
      "sha256": "7822496ae9d4c00bc36ae23e7b312fb5202bcf82038e72bf3cb5e1e218ad61cb"
    },
    {
      "path": "backend/src/student/student-kb-access.ts",
      "sha256": "53feebf4b8a92c4f3b9f569316c44234f955a87bdf38d5bc1514448770aa1709"
    },
    {
      "path": "backend/src/student/student-knowledge-tags.ts",
      "sha256": "d26c023e06ca4fc6d44d00cc3d8e9ace32c65e7be8dd1db65093e6e5ee541dcc"
    },
    {
      "path": "backend/src/student/student-learning-assessment-question-bootstrap.service.ts",
      "sha256": "9f7ba31d4a4f76442fbffc2adf9820f4adb3f2e6edc92ed72d9c47d78cca3259"
    },
    {
      "path": "backend/src/student/student-learning-assessment.controller.ts",
      "sha256": "a4ed94c484d6bac3885c8cca16f84a597c5fc404587b2411303b32afd12fb4e1"
    },
    {
      "path": "backend/src/student/student-learning-coach-action.controller.ts",
      "sha256": "81876c6f66424459a9efd17ab9a1ba9d27263929a26dfc3127090a1693c94cac"
    },
    {
      "path": "backend/src/student/student-learning-material-catalog.controller.ts",
      "sha256": "232429ab87dea3fb490fcd5f35aec95c62788c61a9a79ea6fffe08e4c3d4e64f"
    },
    {
      "path": "backend/src/student/student-learning-projection.controller.ts",
      "sha256": "a24432aed1fad225115c768fb351891fdaec7bab47643806df4b0e8cf327cea3"
    },
    {
      "path": "backend/src/student/student-learning-projects.controller.ts",
      "sha256": "019345ad021c70fbdd313b14cae3dde9a8b44a8b4c387d464a6e0368effff017"
    },
    {
      "path": "backend/src/student/student-learning-round.controller.ts",
      "sha256": "dce2c72cbb71c8ecd14f6ec018a885693280c4e461873c05066cb8b750d8655b"
    },
    {
      "path": "backend/src/student/student-lesson-animation.controller.ts",
      "sha256": "97a9d4f5573a00957b1f41179f58b7e1a87c2b3a13e6ecdacf7fb419af89ad69"
    },
    {
      "path": "backend/src/student/student-lesson-animation.service.ts",
      "sha256": "911f3eade1bca34e4b820a27f8edd003409a23636738953161e1d943edb6a54b"
    },
    {
      "path": "backend/src/student/student-lesson-five-step-guided.service.ts",
      "sha256": "88078b66c779f59aeaa9bf793328b0f6694b9e3947d92fbe44c60e5b211d878f"
    },
    {
      "path": "backend/src/student/student-lesson-five-step.controller.ts",
      "sha256": "9600af0b5469cd8d368ca5ddb5c898361b5bcfa53f7b0f420d7ce3a1f1da8c4c"
    },
    {
      "path": "backend/src/student/student-lesson-five-step.tokens.ts",
      "sha256": "68a4c54bdcde27ab49d9ab16cb188361b25dac41ce10bfda91ba06e3d4cbc20b"
    },
    {
      "path": "backend/src/student/student-paper-assessment.controller.ts",
      "sha256": "c9d987830b171ff652b8064e3f4bdcb0a0981a048a1c79ba0c18cb97da86fcd6"
    },
    {
      "path": "backend/src/student/student-paper-upload.guard.ts",
      "sha256": "456b5b8c1b1e8139741be456eb1ea60459030558c1c531854c0d8b287c84e85e"
    },
    {
      "path": "backend/src/student/student-periodic-learning-summary.controller.ts",
      "sha256": "349888b663f01816f11e1e751a291d2bf449cce3e224da83c1fc67c9bb43e69c"
    },
    {
      "path": "backend/src/student/student-periodic-summary-notification.controller.ts",
      "sha256": "b131f20a6a78dc6a1954b371b8074e7ed165ab5f498207b03837d95de4cd79fb"
    },
    {
      "path": "backend/src/student/student-read-aloud.service.ts",
      "sha256": "862d580ac1e76b0a8ad0365beeb63bd9156348fd70690dd93962edec58949fde"
    },
    {
      "path": "backend/src/student/student-report-tool.ts",
      "sha256": "fe73e9749b5723d2072e163e7d496472428fa9bda0097f94b54fc1c8fb07efee"
    },
    {
      "path": "backend/src/student/student-report.controller.ts",
      "sha256": "bd0edbe555b214c768dc156e151b5f3a706358ce208124901fd342ee0620f38d"
    },
    {
      "path": "backend/src/student/student-self-account.controller.ts",
      "sha256": "6aa21b458424885043da432a02123ccc700299b2562e7a4b7c73013c53822fd5"
    },
    {
      "path": "backend/src/student/student-teacher-task-follow-up.controller.ts",
      "sha256": "913f0dc634c4c9a39789135382e4c3b62140c40e0923e3fb7e68f96b88f43413"
    },
    {
      "path": "backend/src/student/student-today-learning.controller.ts",
      "sha256": "9a48e40b6bf701403651b81c4245635b548c00a97bb824bca3f7640ba5512914"
    },
    {
      "path": "backend/src/student/student-uploaded-wrong-question.controller.ts",
      "sha256": "bc05959eadf212cf47d93d5f3deff4cb390d37a05175c80b47b6a5820cd1f143"
    },
    {
      "path": "backend/src/student/student-uploaded-wrong-question.service.ts",
      "sha256": "79da652b4b01b86923d32448c09016682f66dc8b3d4735d7e4d7411fed84a2d4"
    },
    {
      "path": "backend/src/student/student-voice-input.controller.ts",
      "sha256": "420b08d887fca166c3d6cf8eaee58612508511d1e3f19633fa8334aa83d1cd20"
    },
    {
      "path": "backend/src/student/student-voice-input.service.ts",
      "sha256": "3a18c035189257f9a6f5f5253f731cdf721a9c672255986f381aa4c3a40f8a56"
    },
    {
      "path": "backend/src/student/student-wrong-question-ai-analysis.service.ts",
      "sha256": "2963219931e6bbc82d29fe324b09abc228d9e590f05d09608449991f38a93e48"
    },
    {
      "path": "backend/src/student/student-wrong-question-book.controller.ts",
      "sha256": "617eb164a15b0acfe1f6100f350173cde4556ed2bfadf2ad1c5cc4ef76c97deb"
    },
    {
      "path": "backend/src/student/student-wrong-question-legacy-book.ts",
      "sha256": "6663ae2ed89a61dee33f7d4806e5ca169b6e7b9ebe88e1d8500c50cf656b6287"
    },
    {
      "path": "backend/src/student/student-wrong-question-legacy-mastery.controller.ts",
      "sha256": "3fa174f97340813e4b0f47d5ade1394a3c3fef3f03453b0d916eb2154033eab8"
    },
    {
      "path": "backend/src/student/student-wrong-question-legacy-mastery.ts",
      "sha256": "a97c86f2121fe5b7e15a207335961d2a86ade092ed6fb6911fcfdb811a4d47c8"
    },
    {
      "path": "backend/src/student/student-wrong-question-lifecycle.controller.ts",
      "sha256": "dcf3e8375fabecaaf9772e17fa736c6f4beb839c3b3df3ad504c8122ecfcebae"
    },
    {
      "path": "backend/src/student/student.controller.ts",
      "sha256": "421f5a75dcf8be891da34bfdf754e7a73361f39a2f4ddb361f4c59b0d2fabb5c"
    },
    {
      "path": "backend/src/student/student.module.ts",
      "sha256": "f3701958c5f78be8c6d192eb81e76abbabc9e33c57b07128ab2b2d92235a3f07"
    },
    {
      "path": "backend/src/student/student.service.ts",
      "sha256": "7e168ce583cc3d22e5e63a3cae5312eaf4f26cc06c458e0705076a273f90528b"
    },
    {
      "path": "backend/src/student/uploaded-wrong-question-knowledge-matcher.ts",
      "sha256": "00bd6761ae41ac396fad2d28903754af4c72583834dfc15f80c801caf880bbe0"
    },
    {
      "path": "backend/src/student/wrong-question-ai-errors.ts",
      "sha256": "74629c9a35bd864bbc99d9bcd3ca3d1362ecf95eefd149d7a09331a4c26bad90"
    },
    {
      "path": "backend/src/student/wrong-question-ai-request.ts",
      "sha256": "deb3c4f6fdc6d69388f69ff1e601a4ed08d4f8326b77911764dbc95e36dc27f2"
    },
    {
      "path": "backend/src/student/wrong-question-coach-instructions.ts",
      "sha256": "ae6a39177ffd86d5c28815a9850df42a75110c22ef0b6e1ca45e7822e41ec35d"
    },
    {
      "path": "backend/src/student/wrong-question-conversation.ts",
      "sha256": "7593cc5dc285840ac105b816bbd41e57f965278e8397b44ba239d6680a9d12c1"
    },
    {
      "path": "backend/src/student/wrong-question-dialogue-practice.ts",
      "sha256": "39708182039cc11f1b5256f23eb845b6f63eb5b70f1cf06913abe28042e62242"
    },
    {
      "path": "backend/src/student/wrong-question-latency.ts",
      "sha256": "06a41152a222dd4732320986c5737702df366ebd38ac35976bf3f7038234fbb8"
    },
    {
      "path": "backend/src/student/wrong-question-recognition-preview.ts",
      "sha256": "bf940effce40b80a62ac8d576a32288058b0fa5e5d7b38582e5c8ac3cfc6b60a"
    },
    {
      "path": "backend/src/student/wrong-question-source-image.ts",
      "sha256": "7a7d4c615e4c10f0ce4073131b1735abf2f7635bfb3af3e24e6c54e23a39b876"
    },
    {
      "path": "backend/src/student/wrong-question-teachback-assessment.ts",
      "sha256": "8399b0e3e7cee5ab3d1239c94e549a58daf6f289541f2edeba3f018369381e57"
    },
    {
      "path": "backend/src/student/wrong-question-teaching-response.ts",
      "sha256": "5605e691b127393c373bf437cfdded9fee5203d64204101b5e55fa2b104e1fb4"
    },
    {
      "path": "backend/src/subjects/dto/create-subject.dto.ts",
      "sha256": "4b96736745f03719dcf467102f4068b415b511eb4528028040977c36aed11bee"
    },
    {
      "path": "backend/src/subjects/subjects.controller.ts",
      "sha256": "5769d253ee29fd6a2a54d4c4e0c61863db39abd58a580ddb2368fe9e6d9e50ac"
    },
    {
      "path": "backend/src/subjects/subjects.module.ts",
      "sha256": "7d619a9a016ddcb6c0626415359f61f9fea0519c53dd7d38a5974d54e067598e"
    },
    {
      "path": "backend/src/subjects/subjects.service.ts",
      "sha256": "41d3c819465e6411dcef1fc484d6219a26a2fca36af647813906b335cbfb3ad8"
    },
    {
      "path": "backend/src/teacher/dto/teacher-assignable-learning-scope.dto.ts",
      "sha256": "c4208ebc681b03d47a4c90d76880c8065a772dd7fd89af465043b28fbf136663"
    },
    {
      "path": "backend/src/teacher/dto/teacher-collaboration-reminder.dto.ts",
      "sha256": "0663594d9fc948bf2e8415075a69ea4c71c7597c81b02dd5f75407bbf68f105c"
    },
    {
      "path": "backend/src/teacher/dto/teacher-task.dto.ts",
      "sha256": "bd21341675316e3486f2c8e03dbc66c5f900f0ca210d391db8c4a4f0ab913bc1"
    },
    {
      "path": "backend/src/teacher/teacher-assignable-learning-scope.controller.ts",
      "sha256": "1b3edf86723a1a19d7b66762cbe5bf7d55736755f30b09af9d90b8a130322e94"
    },
    {
      "path": "backend/src/teacher/teacher-class-course-progress.controller.ts",
      "sha256": "bafdde8df8f115e3b363983862214d8f0b527b6d92794a7a679441d9c372ceb7"
    },
    {
      "path": "backend/src/teacher/teacher-class-setup.controller.ts",
      "sha256": "17e45c450ce420a305ba97bd4b823ba3a4971a4b8e5a5327053b8c612987a692"
    },
    {
      "path": "backend/src/teacher/teacher-class-setup.service.ts",
      "sha256": "4096a51fe1fabf05c1d0655cd6dedb37bb1108ad205ec108c8bb1efcc6896d12"
    },
    {
      "path": "backend/src/teacher/teacher-class-teaching-review-notification.controller.ts",
      "sha256": "e1d9b4901cd2299838dbf9753de83dea31f2422c15bce5a2e1ce52ddb237711d"
    },
    {
      "path": "backend/src/teacher/teacher-class-teaching-review.controller.ts",
      "sha256": "7810075a91149c329d3dfc54233a2b74ae27830ae9e4f674a7baa3e237f3889f"
    },
    {
      "path": "backend/src/teacher/teacher-collaboration-reminder.controller.ts",
      "sha256": "d01c9b1e96b6b691f5510cd5db00eb930f96dbaa259b374ae51f3f8284701030"
    },
    {
      "path": "backend/src/teacher/teacher-learning-projection.controller.ts",
      "sha256": "1526af3e6d3d8f149b72df5108237cf108d316b2223c1a88b12885baa877a886"
    },
    {
      "path": "backend/src/teacher/teacher-learning-projection.nest-module.ts",
      "sha256": "653aafa60174cd047946d2a0f2ae4ba3ba89b13ac650cc3e6205818c110f793c"
    },
    {
      "path": "backend/src/teacher/teacher-paper-assessment.controller.ts",
      "sha256": "3f1db15a366dd1854f1109b5a4571738375c05199884c76558b528c801e246a6"
    },
    {
      "path": "backend/src/teacher/teacher-paper-upload.guard.ts",
      "sha256": "a6f21c777af0f5adc605dc76a25a3f017d7d24c1726688725b689bc8352908c8"
    },
    {
      "path": "backend/src/teacher/teacher-preparation-workspace.controller.ts",
      "sha256": "b3a6e3cc5cd9d80c50507738cf897f2ecd7b8cbf4a98838e7cba74a334f8324e"
    },
    {
      "path": "backend/src/teacher/teacher-question-authoring.controller.ts",
      "sha256": "fd7f4d6730998d08443f295ffcbb3c827a83451d25fef18f803a4696fb1e51f1"
    },
    {
      "path": "backend/src/teacher/teacher-task-v2.controller.ts",
      "sha256": "684507ae9095c99a01fdc38e751fbfb55bd38dcf765d1a4265c1b47b2cceb0ef"
    },
    {
      "path": "backend/src/teacher/teacher-teaching-review-job.controller.ts",
      "sha256": "29a8454653d2dcf6f0e7624da419575cea4de78e8e92291095c0cb54d804260e"
    },
    {
      "path": "backend/src/teacher/teacher-whole-paper-batch-ingress.ts",
      "sha256": "af096c85bf182a7c6e93bf08d9358aa2f1828830979ecbd2e354e3818e6fb06b"
    },
    {
      "path": "backend/src/teacher/teacher-whole-paper-batch-upload.guard.ts",
      "sha256": "d20df42e30d3a70457c3c428d1a40591476b9f13c109c0609daae2dc29c312cf"
    },
    {
      "path": "backend/src/test-center/test-center.ai.ts",
      "sha256": "c9e465a1759f0f283a7a350fd548d6bb0b38105fd3a71936f6f28ad44d5d7538"
    },
    {
      "path": "backend/src/test-center/test-center.controller.ts",
      "sha256": "c4b0ab249ea08a83f8520062462df4956c6b82bb2995b56437973053d8b2b9d4"
    },
    {
      "path": "backend/src/test-center/test-center.domain.ts",
      "sha256": "cffc1426fda7d1cf1df4665faeeacc5023ef07d20bc2e7ce2fd08014a2f55dad"
    },
    {
      "path": "backend/src/test-center/test-center.grading-worker.ts",
      "sha256": "d5b43787c16aef756792123f22d1af97ae9d9108ed4d11553ef125d3fd02ea37"
    },
    {
      "path": "backend/src/test-center/test-center.module.ts",
      "sha256": "0022956e3ea2fba1692d5213182c8727ca3aaca31d246a58e7eab4cb4e5d5b4f"
    },
    {
      "path": "backend/src/test-center/test-center.service.ts",
      "sha256": "61f0f929c0f2b9464b9a818d5fdc908eaa1344ded09e6c372720c814dccea962"
    },
    {
      "path": "backend/src/textbooks/dto/create-textbook.dto.ts",
      "sha256": "4d7702a201df8709d7869c67220217e9c44018e5c69f7597d607bde624513952"
    },
    {
      "path": "backend/src/textbooks/textbooks.controller.ts",
      "sha256": "a0054586c9912a1d02572ffa48a93680011caf27647ab0d3917371f0e45f1d18"
    },
    {
      "path": "backend/src/textbooks/textbooks.module.ts",
      "sha256": "db85ddf9a3711b500a628e9d602658ba811627f918b720257ab5f310eca8d6cf"
    },
    {
      "path": "backend/src/textbooks/textbooks.service.ts",
      "sha256": "d0c32df14a58c6798154ea42f83143f7a1e721c7cc93348e37ed39dac09e97c6"
    },
    {
      "path": "backend/src/users/dto/assign-roles.dto.ts",
      "sha256": "6df0016c6729e74ec087c6bb76c71fa79c3894d09726d3e0e0781d954c9bc81c"
    },
    {
      "path": "backend/src/users/dto/create-user.dto.ts",
      "sha256": "7d5a2218a4270b767cbced6d305731370be0c167c00bb2ac486354d9bdaba264"
    },
    {
      "path": "backend/src/users/users.controller.ts",
      "sha256": "b0836256982bf3b81b208bf953f6911b0de50c5deaccb2d48c83ba9f0b61d4fa"
    },
    {
      "path": "backend/src/users/users.module.ts",
      "sha256": "260125d80e0126505c1745a3c4caa41068a089b68b74f3af14230d1fe1cf3892"
    },
    {
      "path": "backend/src/users/users.service.ts",
      "sha256": "ab09ad57162c6a793030aff4eded58f270d3d804624649678f057fcae24a70f0"
    },
    {
      "path": "backend/src/vocabulary/ordered-vocabulary-source.ts",
      "sha256": "4c58fda5c7975015e9f01117fab857fd2dc2c3b41e0b2f8a48cfe3477f87536a"
    },
    {
      "path": "backend/src/vocabulary/source-data/grade7-upper.ordered.ts",
      "sha256": "5dedd1b69909faa31798ac5f98f544ec8fdd8ed5f6269a9a86627c6b45db1f48"
    },
    {
      "path": "backend/src/vocabulary/source-data/grade8-upper.ordered.ts",
      "sha256": "40dfe10d65b7ac79869284eab60201877cf4c165c225f6807074b780d18a8e85"
    },
    {
      "path": "backend/src/vocabulary/vocabulary-demo-seed.ts",
      "sha256": "dc056cc98d067a96db55f850d1032420cb5492fc1ca5096b1944e42558475d19"
    },
    {
      "path": "backend/src/vocabulary/vocabulary-evidence.ts",
      "sha256": "d497f9ec1d6bbfa5227fcee9fe78823407222cdadc7d88d618272e67407f50d9"
    },
    {
      "path": "backend/src/vocabulary/vocabulary-learning.controller.ts",
      "sha256": "c4341db5745ef31c07a335ec8d1d90ce8a564555936a0472677309ea7d0d6119"
    },
    {
      "path": "backend/src/vocabulary/vocabulary-learning.module.ts",
      "sha256": "0f03eda94364b723d072e0be02cc01ba880e80a70d9cb25fe0ee6d9e92b771d3"
    },
    {
      "path": "backend/src/vocabulary/vocabulary-learning.service.ts",
      "sha256": "61f533888d65bedd9107c3fcea40940e5fb3d39a2a83802eb051e5e05d425107"
    },
    {
      "path": "backend/src/vocabulary/vocabulary-progress.controller.ts",
      "sha256": "6b787282bc9b8e7b9c2ffc5b3eb4b968d6a3d29db40d2fc3f4bc03e9fdeb9431"
    },
    {
      "path": "backend/src/vocabulary/vocabulary-progress.service.ts",
      "sha256": "a2548138329aaac4d077c179861d9c53bbd01c6290d9a042aa4c81eabbb308ce"
    },
    {
      "path": "backend/src/vocabulary/vocabulary-review.ts",
      "sha256": "4a05bda0161669e9f6f81e932918696b7d169071f5f18fe54443ebbd82796a47"
    },
    {
      "path": "backend/src/vocabulary/vocabulary-scheduler.ts",
      "sha256": "10d17daab3ad6367bfacc5216aeb136612067f5ff750111c46f8073860bdb711"
    },
    {
      "path": "backend/src/vocabulary/vocabulary-study-content.ts",
      "sha256": "6803e5ea20995f5a2eb4ec944bd14cc49b656bf40ee6561fe47398b1c115d7e5"
    },
    {
      "path": "backend/src/wrong-question-intake/wrong-question-intake.interface.ts",
      "sha256": "0b00df090af7e5c437f54a7db0a503d3fd666c262c6e5c06dd91fa7c7ba92c28"
    },
    {
      "path": "backend/src/wrong-question-intake/wrong-question-intake.module.ts",
      "sha256": "440f9aed7b77bcbbfe4479150fb15f8259d6ca3c69ca5eb9263f8f925c35c0da"
    },
    {
      "path": "backend/src/wrong-question-intake/wrong-question-intake.service.ts",
      "sha256": "2f222e1a3d6790b1d01c1888dd3cdf9d9539c2c20717eaf6f5f6e54ebe754762"
    },
    {
      "path": "backend/tsconfig.build.json",
      "sha256": "3a016b4ee9713cd16295128bad42e6077e5ecd8c2ed225caa7d1e0e3f1c7f03f"
    },
    {
      "path": "backend/tsconfig.json",
      "sha256": "06821774360a8b6ccafb6f45aa7abafb83744ab2a1b67ca370d4f6a18efdfaf3"
    },
    {
      "path": "frontend/index.html",
      "sha256": "88960062f79a576f7be224b3997ece7f73a8611b8e4f868abcf6396b6bdff1c6"
    },
    {
      "path": "frontend/package.json",
      "sha256": "aa6afa53b7c0c0787aced7ff005a608bf2f6fdedc97903c45e6fb304ae11938a"
    },
    {
      "path": "frontend/public/acceptance/wrong-question-upload-fixture.png",
      "sha256": "f5c3c9ee9f3e1a882dff60e06636438c08c405583b3782703b04005324515670"
    },
    {
      "path": "frontend/public/icons/xiangyang-192.png",
      "sha256": "3fae85fca27f488d1ee8c673882f544de581bd0d995a57c0078b653dd1e68b65"
    },
    {
      "path": "frontend/public/icons/xiangyang-512.png",
      "sha256": "9a6f93086f47eeb47917129dd719e3744de5ae67754cc798db0a4e6ef92cf39d"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/media-manifest.json",
      "sha256": "a772277b10e6e1cc172ef5869fd3062143f566eeebc1b3c17feca1908f82dbc0"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-01-42056cd5.vtt",
      "sha256": "42056cd599c916e5b2a6ac44b0b08794b0632c7c3a2a6d9dec0d7ab50824bc6c"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-01-62a560e3.jpg",
      "sha256": "62a560e388d39c2c5cd2b23cac016253eac2c9e8db545987045dcc3c7acb0814"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-01-d355f10f.mp4",
      "sha256": "d355f10fc2941542ee34f9410ee192c26dfc30332ca30773116755d7af7cef3c"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-02-11b55fde.jpg",
      "sha256": "11b55fde0d84f9006a87b062d11fc6a55f2ccc40df663c8fc66bd538505cf535"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-02-4a56a98f.vtt",
      "sha256": "4a56a98fc7080c2aafab8cef935593de29caaea1bdc16712bb6f02af31f54e6e"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-02-645fc9b8.mp4",
      "sha256": "645fc9b8cbb26e8f02264f50abee0d9674000e2eb55972c453358c9685d739c4"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-03-2a08c4fd.mp4",
      "sha256": "2a08c4fd4af7b058c448f799785149afafd56c42f26d91ff57ef8aad40cb4533"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-03-565a203b.jpg",
      "sha256": "565a203b13dc0ef34912dfc41d3b5d01878d7547e5b61c490c4272b42b14eed3"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-03-6e83eada.vtt",
      "sha256": "6e83eada81b90874f24136e226aa4136e9b7ca7aa5ee5582f66ef12efea64061"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-04-55e38000.vtt",
      "sha256": "55e38000cff7d38e8128cf7010cf4c0d525167fb9d0c93442b2639250d741c97"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-04-93e9000e.jpg",
      "sha256": "93e9000e6bdedf83e0f07a5d6b5155ba4cd53a60d9fbbcac22946634b1794a02"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-04-d21d3b4d.mp4",
      "sha256": "d21d3b4d4a895ef2a214027f3afaf1f4205a058608e307ea4e39eb461fd06a68"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-05-0f79bc40.vtt",
      "sha256": "0f79bc401f7714f3614786e23ca10ddd9606af070ffa02dadf8867bc466bbf9a"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-05-bf63b9f8.jpg",
      "sha256": "bf63b9f8c9ebc1ce2c679e267b3d040e7351e0bf020606b4f3483b5e2ba65444"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-05-d53071e2.mp4",
      "sha256": "d53071e2a2a1ca27bc8d00c00193794d4abb8047ec4ae6de1ff0f849e319f640"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-06-387a7a9a.mp4",
      "sha256": "387a7a9ac4e3a491ba75f9b9e1bb17d29d3a172eacca1bda77311b24e062786d"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-06-bf7150da.vtt",
      "sha256": "bf7150da7673d856f19581a1b7f0e91e534736e8ce540a50647cc6c451d9e60c"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-06-dd33b20f.jpg",
      "sha256": "dd33b20f72140f13b4e235b911b35dffb03f654538d9b9bb453f7f80ad5b0bfb"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-07-56031952.vtt",
      "sha256": "56031952b65ff1c6788b885bad28e99fffe4c6568fb71336d89cb0498d975bb3"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-07-787f2651.jpg",
      "sha256": "787f26510e483d916b8489006ebec32e532e6d380c9ea27c556304d47e8ac909"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-07-e7d447af.mp4",
      "sha256": "e7d447afb167c262ac38d78e0d0279975a1a88daffb64063103a9be7867bba9e"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-08-0a511c5e.jpg",
      "sha256": "0a511c5e36532e70b92d1e0931d94bacf4ac11bfca9bd350c5b4e6e55cd0ab77"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-08-2f79d1aa.vtt",
      "sha256": "2f79d1aae24113bbd04db9839a7fc92ce7d8d44211aee9743c113ae6c0d71d77"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-08-bd1c12c0.mp4",
      "sha256": "bd1c12c0d8c88abb6fddf0d7328778efd5bb9d4f8e4f40f7e22e12b7d8cf963a"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-09-152c8abe.vtt",
      "sha256": "152c8abed85c6528a83e844d7fc17138761c0490f2b8a2ef27111e1bf6b0bb05"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-09-8e55295d.jpg",
      "sha256": "8e55295d0bdd769f783d4c29f33b707ee1c7cfd022a207a926b86fa87d45b9c4"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-09-c46783be.mp4",
      "sha256": "c46783be274f2f808b4e2d23414cd6737108b581f098f7e650a00bd19bd20e33"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-10-46c1115c.vtt",
      "sha256": "46c1115cf767179969755458972707741ec6a877feef4603935bf21c7ba32cd0"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-10-7fdb71d7.mp4",
      "sha256": "7fdb71d792d7c2fee5a108ba972c2ce4d7f7047713f36a9bef9f8f85c6676054"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-10-eddd1e80.jpg",
      "sha256": "eddd1e8031903bd9f89595bd268c522f2c6a4f4d2067355ae19d28e1a9273829"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-11-a01c309f.jpg",
      "sha256": "a01c309f92d299ae935bcdddab8264e3d67cef0ad73f16b80ed6e224e26be950"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-11-c6fe267b.vtt",
      "sha256": "c6fe267bb090e7b1a0e5c8d6d3c80813edf83d2d0c68266ffd7a051164b2317e"
    },
    {
      "path": "frontend/public/learning-media/english-unit1/v1/u1-11-d6825409.mp4",
      "sha256": "d68254094e694d65cb15b8cf4badfc1c6bb0da09f6af4c67c1afbe527f4e577a"
    },
    {
      "path": "frontend/public/manifest.webmanifest",
      "sha256": "2c55294152e5a37ad52842f8fc6036a24bfa23b278c1df243f14a415a9449514"
    },
    {
      "path": "frontend/public/service-worker.js",
      "sha256": "c1bba8b76f2eb16ca7b23028645a1db5799d089e70bfdc09ed0b92b3c9851b07"
    },
    {
      "path": "frontend/public/test-center-preview/brand.png",
      "sha256": "4d46690628428f4fe151e0ffe640b40b20c08659bc90815349d6214e342250a5"
    },
    {
      "path": "frontend/public/test-center-preview/english-paper.svg",
      "sha256": "cd7864fb05b0661d782162cab37543e18cbe7fa47fc3bdef9d53377f3f2c3a6c"
    },
    {
      "path": "frontend/public/test-center-preview/math-paper.svg",
      "sha256": "e0a474f4e273c21a22619c2133942d1a241a4ea0d8fd3b63c7769404206ebecb"
    },
    {
      "path": "frontend/public/test-center-preview/triangle.svg",
      "sha256": "b744cac5d9e5246e28dcb03d1052c8aebcda633495a18d4aa9daae63bca2826e"
    },
    {
      "path": "frontend/src/api/collaboration-reminders.ts",
      "sha256": "47c4a7a42a90dd837cd571e03776395a3d1e1094c8ed326a1e2334d7824e1860"
    },
    {
      "path": "frontend/src/api/learner-course-journey.ts",
      "sha256": "2ef742942e7f9bbc1eaa8fef5f5f2112ef011798ae0d8ca984481c05be94383b"
    },
    {
      "path": "frontend/src/api/learning-activity.ts",
      "sha256": "587c79284bdedf54a7c8c199e1f5fed580e26b1b3a064eff07536d3783ad4051"
    },
    {
      "path": "frontend/src/api/learning-assessment.ts",
      "sha256": "48f4502f6cbc5c64dfad7e0a31607492caa767e96e24699e53fcc0d49dea63ee"
    },
    {
      "path": "frontend/src/api/learning-coach-action.ts",
      "sha256": "d9584d0b3eeca53c627bf632854feb552129a5b4216cc59aaf2ef778db1bc3fc"
    },
    {
      "path": "frontend/src/api/learning-insight.ts",
      "sha256": "eec45538ff0ed4337e339305d12107573b88192f42c3f912c87bd90c99e05073"
    },
    {
      "path": "frontend/src/api/learning-materials.ts",
      "sha256": "c697cff0982f302973e56d0e20b26202dff361a34793d5143db74b1f91a786ec"
    },
    {
      "path": "frontend/src/api/learning-plan.ts",
      "sha256": "bd5fb2f4cd5ea1adc8a5a15151d45b354c2cd47f96460629de75cc2cb2668ea0"
    },
    {
      "path": "frontend/src/api/learning-projects.ts",
      "sha256": "e7b52f25e24067a58b41ad7d850893896e78340133a390a9bd0b1529ea440c29"
    },
    {
      "path": "frontend/src/api/learning-report.ts",
      "sha256": "1ffa16d8215c8b7ed9894dd9be93e90aed3af1238369ca7e2814c4676c1fb5cb"
    },
    {
      "path": "frontend/src/api/lesson-animation.ts",
      "sha256": "9a5460803935efe15bf5fbee182b7d3758dd3ad0105eaadb1ce20d7842e515a4"
    },
    {
      "path": "frontend/src/api/lesson-five-step.ts",
      "sha256": "1a256a42714cdcd2ec772a3144e2f46bf81a9d8e0241643828f5cbd249962dcb"
    },
    {
      "path": "frontend/src/api/parent.ts",
      "sha256": "67c1693bb5b5a89e40e31894e62f8f51dad7d6bc16cd7c390cba8c618fd52399"
    },
    {
      "path": "frontend/src/api/photo-study.ts",
      "sha256": "f591696afc4fe79604597f4af7dcf81a082776747c6d4d1713f34c04d85ba1ee"
    },
    {
      "path": "frontend/src/api/request.ts",
      "sha256": "77ea5d4ed6c271aa3dc2bc9250fc431548012be5853c33f82adc291237259362"
    },
    {
      "path": "frontend/src/api/student.ts",
      "sha256": "85094b2bc72f5746fde7e1793cffbe1676e79dd3b90a0b541bcc9af9de0c214d"
    },
    {
      "path": "frontend/src/api/teacher-paper-assessment-batches.ts",
      "sha256": "d75cbf2d29e4757d02702da6655dab93bcb1fc8ec179e6ed76160473777fbe85"
    },
    {
      "path": "frontend/src/api/teacher-paper-assessment.ts",
      "sha256": "d7c5234df1f0184750e088e08ff7108e83b3e6f92266047502c09dcb46435256"
    },
    {
      "path": "frontend/src/api/teacher-question-authoring.ts",
      "sha256": "e47d41a43799e7d56b1a6ddcbb8c5c6c57519f38a43bd1883c0b5459e6a5e137"
    },
    {
      "path": "frontend/src/api/teacher-question-markdown-import.ts",
      "sha256": "4c30acaf515d8c70e53992610366d45acebf5a1e4577308fc1466b29d7d14a87"
    },
    {
      "path": "frontend/src/api/teacher-task-v2.ts",
      "sha256": "47883e34102ec6e2170438316110788aa60f8995b50458cd1995b8d4fa5bb7e2"
    },
    {
      "path": "frontend/src/api/teaching-reviews.ts",
      "sha256": "0f13c157abad389ed62cd6cc925507c3165132bfe2b0134e67d229afc9d5bb4a"
    },
    {
      "path": "frontend/src/api/test-center.ts",
      "sha256": "d7ce027a22fde1bc388daca4d4a9ab8ee4b6684f7afc2a01e0684734a3004a72"
    },
    {
      "path": "frontend/src/App.vue",
      "sha256": "077ad3492d6f58804302a36e38655b5998a9c86b54381dda9add82bc933dd128"
    },
    {
      "path": "frontend/src/assets/brand/auth-roles-v2.png",
      "sha256": "fb0bb7d2ba05fdd905e7170f68cf60445e343e4291a7b91c057ca4529aec98a0"
    },
    {
      "path": "frontend/src/assets/brand/garden-leaves.svg",
      "sha256": "d9dd8d4838016a9422aa9487f4a043794162b813150298460d0c00c844ec3ea8"
    },
    {
      "path": "frontend/src/assets/brand/hero-meadow.png",
      "sha256": "d557427709b47f72843ceb6c8735c28e498e5ab8404c7465531678a2ffc7022f"
    },
    {
      "path": "frontend/src/assets/brand/hero-sunrise-detail-v3.png",
      "sha256": "58be8c977ee9bf698e974f232a240050ebd02c391395f546d5df4a9c700aa4d3"
    },
    {
      "path": "frontend/src/assets/brand/hero-sunrise-enhanced-4k.png",
      "sha256": "10c6e888553a7543eb14f1db62dc0d1cd081cad426666bde99a29f0c5e653f7e"
    },
    {
      "path": "frontend/src/assets/brand/hero-sunrise-enhanced-4k.webp",
      "sha256": "ce4356417239021f84b7dcac7e64cabfa400334ff07ac7b96c970a482393eac0"
    },
    {
      "path": "frontend/src/assets/brand/hero-sunrise-v2.png",
      "sha256": "e0590f966db9a0ba361737a83ae6d33f8ec51a621e449ef2043134f188651114"
    },
    {
      "path": "frontend/src/assets/brand/homepage-ref.png",
      "sha256": "591a644d8fee7556638b1bf03b67506c22067c30a7d4c32dd4a8da894098ad0e"
    },
    {
      "path": "frontend/src/assets/brand/logo-mark.png",
      "sha256": "4d46690628428f4fe151e0ffe640b40b20c08659bc90815349d6214e342250a5"
    },
    {
      "path": "frontend/src/assets/brand/logo.png",
      "sha256": "46cc30673a81cc03f3f85bcc290b0c9f285c845dbf32fc5ddb7d6c2dfbf3ab8f"
    },
    {
      "path": "frontend/src/assets/styles/global.scss",
      "sha256": "9fb70e355e51fdda38a699e592f03dde7424a9155ef1013b8cde5ab9312c609a"
    },
    {
      "path": "frontend/src/assets/styles/index.scss",
      "sha256": "7b9e8afe61d5ec122a5c645db29c6c3b1ca20163a1dc5f5f77e6e5be1991ac23"
    },
    {
      "path": "frontend/src/assets/styles/reset.scss",
      "sha256": "3a9f6f66ae7189b5da52e886ce2007a27bb14bc793fa4abd930b02f463b38210"
    },
    {
      "path": "frontend/src/assets/styles/student-garden-learning.scss",
      "sha256": "102bb61d1fa0a7890451aaf210f142a63642fca69c1a5aae35e7c49849467fdb"
    },
    {
      "path": "frontend/src/assets/styles/student-garden.scss",
      "sha256": "42afd4186d380fee5e480dec64b6e4baec109171a021c2f80315d4ca103831ee"
    },
    {
      "path": "frontend/src/assets/styles/student-meadow.scss",
      "sha256": "5f6c8998b0c9faf4ba1215f1870165450ff8f6fbbac4d9b968aba6584cdbb1a6"
    },
    {
      "path": "frontend/src/assets/styles/student-sage.scss",
      "sha256": "87dc00809383de96808ce9a24e982d17f431abc2fba60c5049a1f08aab5f4db8"
    },
    {
      "path": "frontend/src/assets/styles/variables.scss",
      "sha256": "83b9f4853988e39c8a86ee7cd27a4aaec3c94b0a4952a0c12009df528c74b1e4"
    },
    {
      "path": "frontend/src/components/BrandLogo.vue",
      "sha256": "f0f4f8aa2407ecdbaa68648541a5111b9cc01b4645d623f1427e16fd15e06cd7"
    },
    {
      "path": "frontend/src/components/GrowthFeedback.vue",
      "sha256": "6bcf30aa9d42467967694532f006c69f05308d3392e0cc02326f439e0a24a812"
    },
    {
      "path": "frontend/src/components/InstallShortcutEntry.vue",
      "sha256": "3479522f001cd1ce66b3eadc22f7bf876072bedfec02e995df1e05f79f1bd686"
    },
    {
      "path": "frontend/src/components/InstallShortcutPrompt.vue",
      "sha256": "0e8948ef175061666a66a943a608c9e484f3b3b5408e1a6aa8716779c25672ca"
    },
    {
      "path": "frontend/src/components/learning-report/LearningReportAttachment.vue",
      "sha256": "fb15cfd6a05612e38c1682b91340c62d5e81728395e74ac747232d759123335b"
    },
    {
      "path": "frontend/src/components/learning-report/LearningReportContent.vue",
      "sha256": "5cb472a96e7f9258c125a295b3343106fa119ec73fa43077c3e79f797fa4ffa1"
    },
    {
      "path": "frontend/src/components/LearningInsightCard.vue",
      "sha256": "fd688268695948d9d5a71d9e398a38d64694267e3bb9ebe179aa82006067c89c"
    },
    {
      "path": "frontend/src/components/MobileBottomNavigation.vue",
      "sha256": "95f843e65dd5b25909a194bb2646c742a8ec92fb102b995fa4090da74e28e85e"
    },
    {
      "path": "frontend/src/components/PageHeader.vue",
      "sha256": "78da996aa58c5760b5ef01b1103e8ddf154bb186a362296f6a098a4cb0a48bb7"
    },
    {
      "path": "frontend/src/components/photo-study/PhotoBatchReview.vue",
      "sha256": "d5f8ae29bb369445af296a576139ac1d14d46958f5ee2150a5e361559033d4ff"
    },
    {
      "path": "frontend/src/components/photo-study/PhotoCamera.vue",
      "sha256": "99b3792f1b7817216b7d582d5c739d3cd0f594cc83fd14e948041657d3ddc331"
    },
    {
      "path": "frontend/src/components/photo-study/PhotoCameraCrop.vue",
      "sha256": "128692f48bb0f06b5a3e5e33cb9d648b2ce5ab78c9f3d78b34e035d7f76c97ee"
    },
    {
      "path": "frontend/src/components/photo-study/PhotoRegionPicker.vue",
      "sha256": "aac5e91b245b0b76cdcf4bbdb7cc12c847dcc9049794ca1f9046541bc89953ed"
    },
    {
      "path": "frontend/src/components/ReadAloudOptions.vue",
      "sha256": "3ce89ffc2d0cf96a001dd64449fc638aec6d55290773951807f87c3ab30c4b17"
    },
    {
      "path": "frontend/src/components/README.md",
      "sha256": "8902a7b58d5fc929eea378559fa9c9fec08e78b26d85b9b9a19f04a15f1b3b0a"
    },
    {
      "path": "frontend/src/components/student/AssessmentAnswerCard.vue",
      "sha256": "c0c4d2077502c29d00a74d9f2b0d5db2110562dd024bc82ed27d0a5fed320d0c"
    },
    {
      "path": "frontend/src/components/student/CoachAnswerOptions.vue",
      "sha256": "5147634b3ae98fcdbddf4623712f1df3eb0aecbd27b3227d76488ab31ea4ca40"
    },
    {
      "path": "frontend/src/components/student/LearningAssessmentWorkspace.vue",
      "sha256": "fa6432d572112b3737d4eebe1decc7cd0125b0d356133c90bd387a62bbe5ca93"
    },
    {
      "path": "frontend/src/components/StudentCard.vue",
      "sha256": "775f01c76ba01a3cbc8c6f7974858a970d7fdecd22ac4134647fa36b0c5f3c7b"
    },
    {
      "path": "frontend/src/components/StudentCollaborationReminderCard.vue",
      "sha256": "bec6b9c23c453042a5e46fe825b6de16e6d62b3db10d22ce1bd49b1aca7deffc"
    },
    {
      "path": "frontend/src/components/StudentFamilyAgreements.vue",
      "sha256": "2e7509b4f0a17d96da97c9e73578f8340c5234ccd9cd0a27377c033f022bf2b3"
    },
    {
      "path": "frontend/src/components/StudentLearningOverview.vue",
      "sha256": "5839bc19d53698fe21848bc5461f78ceb3df89f73276b9d1d4b9d96dc3afa5f3"
    },
    {
      "path": "frontend/src/components/StudentLearningReminders.vue",
      "sha256": "9bf6e02170ce445997f95eb7484e63672f305a4442c7b30127b802be26ffda90"
    },
    {
      "path": "frontend/src/components/StudentPageHeader.vue",
      "sha256": "b362b76a7e01fe2075bd643297d8a6a791c11deee69d164738eab0660697271a"
    },
    {
      "path": "frontend/src/components/StudentProfileDrawer.vue",
      "sha256": "22c8f50dd6dbd38c4049a7d00f7765a04974c36cf1dcf82e31482edafa936f60"
    },
    {
      "path": "frontend/src/components/test-center/CropSelection.vue",
      "sha256": "0aa8358dcfb180a3c2459b5be6fc1071bc849bd49fa74290c5ab7dbba835db7f"
    },
    {
      "path": "frontend/src/components/test-center/PreviewNotice.vue",
      "sha256": "55effb1433e6f3a47d92f2c0d3d5c38dfa1493179e651a923b94a8f48e3465f3"
    },
    {
      "path": "frontend/src/components/test-center/PrivateAsset.vue",
      "sha256": "916a81993945d7f61a659bbf9cfaff36f54561100a26700d5f6d80612b0204b3"
    },
    {
      "path": "frontend/src/components/test-center/TestDialog.vue",
      "sha256": "ac79866f209bf5ca2c881c0638eaefd92ffbd5325660b1fcc880c274de9fc2d1"
    },
    {
      "path": "frontend/src/components/TodayLearningSection.vue",
      "sha256": "c0a0129f73f5f44e4c50750368a84b6bd04742a1705cc16149aca85b25c7a2d6"
    },
    {
      "path": "frontend/src/components/VocabularyProgressMap.vue",
      "sha256": "fd498513193f78517c1479536b8bc0f12508f8e5c7863fb42b046c7080ef604e"
    },
    {
      "path": "frontend/src/components/VocabularyWeakEntry.vue",
      "sha256": "ddd6e86bec5b3b81f7e1d3c40cae5bd4d9dfe7bae2e5c5bd1656022188044c7f"
    },
    {
      "path": "frontend/src/components/VoiceInputAvailability.vue",
      "sha256": "df84c956c261ee1e5f393ab809de6eee7a08f6553652213146c368e21c4dc60a"
    },
    {
      "path": "frontend/src/components/VoiceRecordingFeedback.vue",
      "sha256": "4b65b8aff2d4024c95376d60c0c664dc68b779839fbc911f54bc83a3ca4045b5"
    },
    {
      "path": "frontend/src/composables/useEnglishReadAloud.ts",
      "sha256": "0a25879d0959f0043ca82b5f26a0167cfe6ec3a110c585c3cdf1732666cd4d9f"
    },
    {
      "path": "frontend/src/composables/useLearningCoach.ts",
      "sha256": "da7a3cbf28a387ec16ab47324ca5450ae91fb0daffe7c8402125ab32a784006e"
    },
    {
      "path": "frontend/src/composables/useLessonAnimation.ts",
      "sha256": "c4e3f861af3a9a611a8eb911db4e9c6423bf126e94f0ffba1569a61e4ee9d892"
    },
    {
      "path": "frontend/src/composables/useNavigationReset.ts",
      "sha256": "f90cc58cce61ff1b0c469eca0c2b9a8656034e1f25078964c0ed89108ecd02a8"
    },
    {
      "path": "frontend/src/composables/usePhotoCamera.ts",
      "sha256": "cc50afed060d90c6d416297f26d2dbdb1b48cfcff8968fc7a5ef73ce0953757f"
    },
    {
      "path": "frontend/src/composables/useRequestElapsed.ts",
      "sha256": "6b2c301c622c0fcf99ff9032361f809849986a2f46da420120b65d39de2b56dd"
    },
    {
      "path": "frontend/src/composables/useVoiceInput.ts",
      "sha256": "18f1b6268ddffed9caffbd625da69f688954f6772456a1f8d290a50030883748"
    },
    {
      "path": "frontend/src/config/constants.ts",
      "sha256": "3f1f22f700da343f4be0af6557d5ebfebdac188c2e77b99859764620d4a93761"
    },
    {
      "path": "frontend/src/config/holidays.ts",
      "sha256": "5682d86f65dba789f5b7a1ae04884a414fdae20e592a298b476e3ce24a87ab51"
    },
    {
      "path": "frontend/src/config/learning-round-release.ts",
      "sha256": "2857a710c36e4ea84b37dec196d2a647a31575582228bdbd44253c60fc581e24"
    },
    {
      "path": "frontend/src/config/student-ai-entry-mode.ts",
      "sha256": "d1636c71790c5a04b4b60fa8bd7185342950f64c48d46946f1abef25b21e8564"
    },
    {
      "path": "frontend/src/config/subjectColors.ts",
      "sha256": "bfcaa4d52df2684c1682e7913add748fb186247562dcf9f69a0570ca0e3da0fb"
    },
    {
      "path": "frontend/src/config/teacher-workspace.ts",
      "sha256": "0b687cda3350eb69568df109157ad7ca5df27ac54805357365e7098279ecb867"
    },
    {
      "path": "frontend/src/config/theme.ts",
      "sha256": "21812aa8464e2495129f9016401acf861b13510ce91ce0cf36e21316623a7ef5"
    },
    {
      "path": "frontend/src/env.d.ts",
      "sha256": "100470970fc4267c0fa917b67dc906c4b24be865a430ce4023b58bae5dce295e"
    },
    {
      "path": "frontend/src/layout/account-actions.ts",
      "sha256": "b5a5b68f5033822736f4db839529938786659be0010c26d1cd42c4af49860e1e"
    },
    {
      "path": "frontend/src/layout/AdminLayout.vue",
      "sha256": "76e1f33e0767966799fb958d1a64db25502ac390f7b1ec801a23918b93d13906"
    },
    {
      "path": "frontend/src/layout/AppMainLayout.vue",
      "sha256": "04c84c32f3f3023549678c77d91cd6802eb07eb354db6ad40575f370ce17601b"
    },
    {
      "path": "frontend/src/layout/AuthLayout.vue",
      "sha256": "b3f0ede9a4d367105d90bb56a0ca1c1d2965827410bf64dc55fe0b15a01f2c49"
    },
    {
      "path": "frontend/src/layout/components/AppFooter.vue",
      "sha256": "88e0b46e7a841615e2ecae2e450d166f5a870bc3670c75a839406966f4f3eea6"
    },
    {
      "path": "frontend/src/layout/components/AppNavbar.vue",
      "sha256": "6252f103ce1772f1c06654c57acd14c75daa31fecd67e5fba0c7c4c671e7ec69"
    },
    {
      "path": "frontend/src/layout/LandingLayout.vue",
      "sha256": "51aa88af1efacc8189f3cb8e5d1491af4f40997466c8036a8933246dd443380d"
    },
    {
      "path": "frontend/src/layout/ParentLayout.vue",
      "sha256": "01d4f6b85c48788e70504bb673fc1b3a9dea98ffb5aec7c4cec0d5686ce4ca90"
    },
    {
      "path": "frontend/src/layout/StudentLayout.vue",
      "sha256": "816f29390fbd318ebae0de301fc879e301d7bfeaebc09ffb2743dddd4e1305bb"
    },
    {
      "path": "frontend/src/layout/TeacherLayout.vue",
      "sha256": "85d631a30a20f372959baa61e08b15e137b41a3cbd872b3a552dd2a74d3df27b"
    },
    {
      "path": "frontend/src/learning-media/authoring/.gitignore",
      "sha256": "96867942c2b217544349a15377d994b24e84908daf75de6b230779c28f56f136"
    },
    {
      "path": "frontend/src/learning-media/authoring/characters.jsx",
      "sha256": "11ab4e8226ad16d6f9fcd3094e56541b4b4153dfc981bc110605fe6c9cf05671"
    },
    {
      "path": "frontend/src/learning-media/authoring/make-audio.py",
      "sha256": "69cf498a56a54395915ec3c706d640ced6788648276f722b51eb95530c4eb7f1"
    },
    {
      "path": "frontend/src/learning-media/authoring/render.mjs",
      "sha256": "c17c5dd8518a68e3469c0c7b27eb823472ee634098819803396576bb3f5eb836"
    },
    {
      "path": "frontend/src/learning-media/authoring/scenes.jsx",
      "sha256": "d850588e3f75a26937158047b072e15d35e4eab9998a3af3f8a72b9adc33e24e"
    },
    {
      "path": "frontend/src/learning-media/authoring/unit1-scenes.json",
      "sha256": "d56e236c56425e57c6b466fa4ec5b67ca965fa01e57ee2fdc2ae65f1b02b5642"
    },
    {
      "path": "frontend/src/learning-media/authoring/Unit1.jsx",
      "sha256": "20079b1af64dc74e7c8b47426180ea970f00a26f06b12cb86f85cb8b84d8dfec"
    },
    {
      "path": "frontend/src/main.ts",
      "sha256": "06b3ddacef9f757f884577a2c4f0c53ef8a390f38995a74482ed14b470502ed9"
    },
    {
      "path": "frontend/src/modules/ai-coach-latency.ts",
      "sha256": "f8dcec709bc831fcdb31f3b061846e87ab3b915754fd1d59b8060222417ca927"
    },
    {
      "path": "frontend/src/modules/auth-session.ts",
      "sha256": "ebe6ef27b1d4bc78bfe73a2d68f59ce821586e70320a78041f9bf4182cb1aa33"
    },
    {
      "path": "frontend/src/modules/chat-turn.ts",
      "sha256": "83d562452f87da7d6cbb6e414170f1df687b9d5534833631b238fd9c04cc5901"
    },
    {
      "path": "frontend/src/modules/coach-composer.ts",
      "sha256": "d7b44aacf0ea6a80321c61014cbc127cad0fd18e0e3632622e64771cdd73f187"
    },
    {
      "path": "frontend/src/modules/coach-material-selection.ts",
      "sha256": "fc233674247499020253618656a3d0ddd31bf008708e974481919e36a8327a0b"
    },
    {
      "path": "frontend/src/modules/coach-model-label.ts",
      "sha256": "5d835cb33e1067a36a1d4d61eba37d6830b18bd69580992f9377543512cde679"
    },
    {
      "path": "frontend/src/modules/coach-session.ts",
      "sha256": "2596fca80775a5dd28befa9b565e91a467c9b93e5e5f1750716398a21c337656"
    },
    {
      "path": "frontend/src/modules/course-shelf.ts",
      "sha256": "97996ea518c407d1d801b96f69953b3aea2bce1e9907180708ee3d933e53073f"
    },
    {
      "path": "frontend/src/modules/default-coach-conversation-instruction.ts",
      "sha256": "cbd919478efa0977197b197ce0cd3e5d8e169d4a9191c8da1c06bb1791aebba9"
    },
    {
      "path": "frontend/src/modules/goal-suggestion.ts",
      "sha256": "4ed1176b9d977f9495d20883dd1878f3d1568198b68fcd98065d062d567ca6aa"
    },
    {
      "path": "frontend/src/modules/install-shortcut.ts",
      "sha256": "8088a9fd39d791e0c5617419d49727ce071d50356f3e3144340245d88ce92568"
    },
    {
      "path": "frontend/src/modules/learner-course-journey.ts",
      "sha256": "63a2bb11a6795bcccbe8b1d6fe566201f4a700953022df51613bcc9dd287065a"
    },
    {
      "path": "frontend/src/modules/learning-answer-workspace.ts",
      "sha256": "7f5faa19b3aa93932671235490c95c9d8cc8a7860ea8bc8b2724070250f8475f"
    },
    {
      "path": "frontend/src/modules/learning-assessment.ts",
      "sha256": "ff4f38a88238e74ae2f041fc2ecde27322047af161bf88b73c38aff7e59eb76a"
    },
    {
      "path": "frontend/src/modules/learning-coach-action.ts",
      "sha256": "790345e36484f47af799fedd404a37b5a6131bb950f6604e3dddd42917979be0"
    },
    {
      "path": "frontend/src/modules/learning-completion-feedback.ts",
      "sha256": "16beb5b338abe78b4c38ef3076334bcbd996a970f580728628bd95c64e7211fa"
    },
    {
      "path": "frontend/src/modules/learning-insight.ts",
      "sha256": "7f4836f9ab620718051cfadea4dcb25b0ccbf8d83c93c34a55df7448e6b25ac0"
    },
    {
      "path": "frontend/src/modules/learning-materials.ts",
      "sha256": "4359dd807380d1158fa3fad8ee543b2ec5ed1679f20676e6bbff22af5378086c"
    },
    {
      "path": "frontend/src/modules/learning-plan.ts",
      "sha256": "5a63515f5752b316a191c5544dad69cbae8735edd8f94c6b0c6693b4baffa8f7"
    },
    {
      "path": "frontend/src/modules/learning-report.ts",
      "sha256": "32dbd809063c7d914d7652536ec99adf759b9b3612823bcb4a6dc8ec5eb849e9"
    },
    {
      "path": "frontend/src/modules/learning-round.ts",
      "sha256": "724ce7191501a8e6b345fe25b5d4c8683c62430f760b43e3896908a799492f61"
    },
    {
      "path": "frontend/src/modules/lesson-animation.ts",
      "sha256": "7daf47ac159d68f9b4690bfa42999354b2fb5940cfc255308c3650a25ee3d007"
    },
    {
      "path": "frontend/src/modules/lesson-five-step.ts",
      "sha256": "c22f28f7c16a746343946e1a897a971064552bf83cff2a671879b9ddb8d76a6c"
    },
    {
      "path": "frontend/src/modules/parent-guardian-relations.ts",
      "sha256": "dbb46e897abbadef11269a1f2d6be0a6672d50809c288a23c2237559031406c8"
    },
    {
      "path": "frontend/src/modules/parent-notifications.ts",
      "sha256": "69e84ea816e48ea5d01b86d224de2dbcd2d621ee0f44c9fe4c5efc3c54023b82"
    },
    {
      "path": "frontend/src/modules/parent-practice-report.ts",
      "sha256": "07d9ff9fb991657f20c29084f336ac9b7e462385612c53737ece6623b2223f70"
    },
    {
      "path": "frontend/src/modules/parent-progress-report.ts",
      "sha256": "6a5b810ec3b76dd591cacf7f1d66e5a124d81ba776d759b2bbff424c89260e9b"
    },
    {
      "path": "frontend/src/modules/parent-reminders.ts",
      "sha256": "0ce0c25726743e27132e3de9266e8519fe1007d53bbd7ce8f05aac60384a393f"
    },
    {
      "path": "frontend/src/modules/parent-self-account.ts",
      "sha256": "8ac18a97aa9960638ddbeac613cd6906c41a7322a505e356ed594a60ae03bdce"
    },
    {
      "path": "frontend/src/modules/parent-task-calendar-future.ts",
      "sha256": "d9d3a1d2eb8356af6aa2631f0ffa7f5091205b2db39de4f4bd80c44c6ecca3fc"
    },
    {
      "path": "frontend/src/modules/parent-task-calendar.ts",
      "sha256": "1876279358bbb1d84a8919ade9117ee4233088129280cb5e10ee91c399a41751"
    },
    {
      "path": "frontend/src/modules/parent-task-summaries.ts",
      "sha256": "242ed986e515d92fd1e3039ca68141a1a0a96f2e931db99d1dd3e874b601bb6d"
    },
    {
      "path": "frontend/src/modules/parent-task-summary-children.ts",
      "sha256": "75813ced093f215189437244170dc34c2c9ccd7e6d354379641d7e7fc2d8125c"
    },
    {
      "path": "frontend/src/modules/photo-camera-crop.ts",
      "sha256": "21652287a924fd2aa952ca87138ae2ccb7380fec2ae1863e94f150e38b2f14d2"
    },
    {
      "path": "frontend/src/modules/photo-study-image.ts",
      "sha256": "5a5cafedecef5714112e4f09c47bac01ff7d12d1c99659aa1e1c8ae5f48c6b4f"
    },
    {
      "path": "frontend/src/modules/photo-study-navigation.ts",
      "sha256": "e0fb98d08bfcd427aea9218ca79187424308b10fe707cc7d58609a987fb18f44"
    },
    {
      "path": "frontend/src/modules/photo-study-save.ts",
      "sha256": "dac664953f2705e4985c7578d3b0b4c7a7d00c22846e1f3e6379e5e725392978"
    },
    {
      "path": "frontend/src/modules/photo-study.ts",
      "sha256": "b70f9db74805f7f55df2a76ed7ec8d4d6b5d6588fe24fafb6103383295f07c7d"
    },
    {
      "path": "frontend/src/modules/product-analytics.ts",
      "sha256": "8b5c1aaaa1bb923a928407406caeb2db5e68ee743766fb347e0b4ed3a038ae9e"
    },
    {
      "path": "frontend/src/modules/product-usage-clock.ts",
      "sha256": "eb9048b7b8dc6fa56d048f7c6acd490ddb378d0adc0f7183d28c92ed70c4d97c"
    },
    {
      "path": "frontend/src/modules/self-directed-courses.ts",
      "sha256": "9691f6979b2c0e51ff634d439b00be33beb0386ccbf3ea5d221e143ba93151b2"
    },
    {
      "path": "frontend/src/modules/student-account.ts",
      "sha256": "829a3926a245e4b7ff9997829730a2ebbdc30a9599ad3fdb45f08e260ffc3605"
    },
    {
      "path": "frontend/src/modules/student-attention-center.ts",
      "sha256": "b6bcffe24172ecfbc640cf2904af59336b3cdac9050f796f447d2b52e1cfc545"
    },
    {
      "path": "frontend/src/modules/student-collaboration-reminder-inbox.ts",
      "sha256": "77bab95b0b120f4f5940f69ebdd219a2a1f824f287679599010c7015b69c599f"
    },
    {
      "path": "frontend/src/modules/student-paper-assessment-upload.ts",
      "sha256": "69a6e3f28a43f23d75b7e1fde1cef866933411a1b5d70c50e73eaa412f792260"
    },
    {
      "path": "frontend/src/modules/student-paper-assessment.ts",
      "sha256": "f722864a3276c7680c2fb01967eb05f1ecd2e673c1bde2a9d965d80e086d8114"
    },
    {
      "path": "frontend/src/modules/student-periodic-learning-summaries.ts",
      "sha256": "0fa988af2d9d7b303684cc74e9981f344c85d5f0b917f88784ce1ab1de73480b"
    },
    {
      "path": "frontend/src/modules/student-periodic-summary-notifications.ts",
      "sha256": "ed5cf26637510dc930be36d02a6e8afe5535bab12ed973693f5da20f217a9520"
    },
    {
      "path": "frontend/src/modules/student-style-theme.ts",
      "sha256": "193f69ac6a8d13d9c0df280e5a0ba377d00704cbf9bca0f5ecd9b7c3b9510467"
    },
    {
      "path": "frontend/src/modules/teacher-paper-assessment.ts",
      "sha256": "d0c35542555adc2952939bbd9b1bef1c79b2ee911342d00aa6f66b9577efe6c2"
    },
    {
      "path": "frontend/src/modules/teacher-question-authoring.ts",
      "sha256": "0edc6b61880d284b78a05f2dd0331332d964b0503ec954346e0e246c57d44187"
    },
    {
      "path": "frontend/src/modules/teacher-task-composer.ts",
      "sha256": "743bc17d8003b16d81cf56eae9bbf2381f2449099cd28868a82f95bdcbce5ab9"
    },
    {
      "path": "frontend/src/modules/teacher-task-v2.ts",
      "sha256": "2e7b372f9ed95122c74575e6aa838fbec674dad0e120854d754cf40cea5f71bc"
    },
    {
      "path": "frontend/src/modules/teacher-whole-paper-batch.ts",
      "sha256": "556fcfba3ba9f13bba35afb3615cbc337126be01b053a069ee4dccde66a4d0f1"
    },
    {
      "path": "frontend/src/modules/teacher-workspace-context.ts",
      "sha256": "28b37910f40fd633b18d101154353bef26924869b4d433bcd871960559dceaef"
    },
    {
      "path": "frontend/src/modules/teaching-reviews.ts",
      "sha256": "ea407c2f0a40f8cd1fa47fe8b24af2d21dd962c283aa1c8fabf11a377c747131"
    },
    {
      "path": "frontend/src/modules/test-center-preview.ts",
      "sha256": "5d8b44977b26df4917cdd532e21bc1b68e9eeb0fb93d3141c167617c054ef963"
    },
    {
      "path": "frontend/src/modules/today-learning-overview.ts",
      "sha256": "e9c0830d49b5f4516bac30701ee25d623e44d5443168cd63d226994cce019716"
    },
    {
      "path": "frontend/src/modules/wrong-question-coach-route.ts",
      "sha256": "ad27c6cd70090cebedc9cc659a6ee0d0478622caf96e4b265f46001d3dbed57a"
    },
    {
      "path": "frontend/src/modules/wrong-question-correction.ts",
      "sha256": "0c600e844dcdf44c33493d44bb1a82fc24be1f6daac6d005dc463ebeb25d5919"
    },
    {
      "path": "frontend/src/modules/wrong-question-geometry.ts",
      "sha256": "ea4c7c460de11b226606d7c01135be1681ba1f5e32e0324f7cd9eafa7601dfb9"
    },
    {
      "path": "frontend/src/modules/wrong-question-learning-session.ts",
      "sha256": "b003278f219b5d5e06cbd8f54ebdae2899215358d31b5fae183e9f723099feac"
    },
    {
      "path": "frontend/src/modules/wrong-question-load-failure.ts",
      "sha256": "ad5a9a455196cbd47109d5cdd68d1549cb6a0d4f7b1f2aae4a4bb7f7daafc835"
    },
    {
      "path": "frontend/src/modules/wrong-question-notebooks.ts",
      "sha256": "406bfc58cc29c98a7c1d5b3eb0f645b93c90ff32d6f8f994913bb4baae84fa10"
    },
    {
      "path": "frontend/src/modules/wrong-question-session-adapters.ts",
      "sha256": "e1a08f179da0c4d356318a932e3e0ad3391bad0577d95cf7ede2377f6a5df958"
    },
    {
      "path": "frontend/src/modules/wrong-question-stream.ts",
      "sha256": "360708c3b539ce123d1de9e2f92038b6f6da33f519ff046f1e2d2636877b0ab2"
    },
    {
      "path": "frontend/src/router/guard.ts",
      "sha256": "329ca056ef4d34f3e03cdfa09373f7d6a85e84a7d41e2089ab6b63c515939852"
    },
    {
      "path": "frontend/src/router/index.ts",
      "sha256": "d15b2936c7aef64c05ad09ed415d0032ee168ce3778d7f53d37a65fdd981b12b"
    },
    {
      "path": "frontend/src/stores/app.ts",
      "sha256": "b147ff136bd583af01d43753869e8d4d158b5c3aaa6291e8d27d0d65ad48c13f"
    },
    {
      "path": "frontend/src/stores/auth.ts",
      "sha256": "f6d8efc2de4f86edcd3d40627c5a6da54e96116dfed14f8193b11aa16ce463b5"
    },
    {
      "path": "frontend/src/stores/batchGenerate.ts",
      "sha256": "52b4487eb36a36c9dfd024fe137a8a00cc578e5bffef17447f63f385f1f68562"
    },
    {
      "path": "frontend/src/stores/index.ts",
      "sha256": "a5838f2654fb92ed4748f8e34f7a28d6233c966123f27e3f86af7a099366c55c"
    },
    {
      "path": "frontend/src/styles/english-read-aloud.css",
      "sha256": "c41f2387f23a1cfeeb3b08a667a3bf56437dd757ad497c80dafd072300bd2093"
    },
    {
      "path": "frontend/src/styles/management-layout.scss",
      "sha256": "cd20e0bad4e22c2875b1f90a80728f0a68e9131c0422d6b64583c1d5ccec729e"
    },
    {
      "path": "frontend/src/styles/test-center.css",
      "sha256": "91d481f93bfb3aa27fc391caf1a6f7566216f84dfa67c90a189eaacecf3679ec"
    },
    {
      "path": "frontend/src/types/index.ts",
      "sha256": "6792d4a8b59f25af29624b7f62517346262a4d713b436314cea881b967694d05"
    },
    {
      "path": "frontend/src/types/markdown-it.d.ts",
      "sha256": "e404bf7f1412af6a8b2bdb6bb2790ac066d5b10ee7647758420a123e8fb36b50"
    },
    {
      "path": "frontend/src/types/router.d.ts",
      "sha256": "5a9fec3e5292252c3869c457acf8a6c4800ac8b59b2cdf1d859c1ef7a7efe061"
    },
    {
      "path": "frontend/src/types/user.ts",
      "sha256": "9ba5e0325bcbcb4e03f0b52b1c22ee623bc0dd2c92cb00ed8505f651758b0099"
    },
    {
      "path": "frontend/src/utils/aiCoachQuestion.ts",
      "sha256": "1ac02a6bcaf0448de2c5e5354cdeee88ab09d5db85f6a296d370bc59b041c036"
    },
    {
      "path": "frontend/src/utils/coachConversationPresentation.ts",
      "sha256": "aeda5edc2d69f296e50476f74ec40720645b031b27a61b0571edc4e6cfa0720c"
    },
    {
      "path": "frontend/src/utils/courseCoach.ts",
      "sha256": "a91116a8751578debdc5d59b0bcc4e01a7947206bdc68ee4592a9b7a8ecbf127"
    },
    {
      "path": "frontend/src/utils/geometryDiagram.ts",
      "sha256": "f357144e742a251bb81e3a0c55b82636022cf4588b596df6b4e8cf121af492a8"
    },
    {
      "path": "frontend/src/utils/loginError.ts",
      "sha256": "7f02d57d4b9a70d8017aebef8e7ef512006b19f231e9bbfa67101507e2aa6bf0"
    },
    {
      "path": "frontend/src/utils/mathDiagram.ts",
      "sha256": "1fdc206541693c2748e160757d192b9f95f661ef09386d80e4755d22ed915449"
    },
    {
      "path": "frontend/src/utils/mathMarkdown.ts",
      "sha256": "364b27193d46ec2f74537ebcc2cd32854fbbcb467d54574dd0b50b8120d9be0f"
    },
    {
      "path": "frontend/src/utils/richMarkdown.ts",
      "sha256": "58138ff322bb5d86b3d8156d9b7846b2611b9a3db96782ba5276c822c89de7ad"
    },
    {
      "path": "frontend/src/utils/storage.ts",
      "sha256": "6a5a3c7f8b2177e475e86ed8c295fbcd6722f818c6eb0aa581391a06718a5900"
    },
    {
      "path": "frontend/src/utils/wrongCoachPresentation.ts",
      "sha256": "945a6259c0792acb29185896b9aca4dd4b43be97ac10f7f14d82abd6899e1813"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/geometry/curves.ts",
      "sha256": "42ec75c2b84354ae8bbfb49790011af2f9301755eb3812a966f39eada8176db6"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/geometry/index.ts",
      "sha256": "3f1d623234e42aa0fb8a9305c7396e2837c03824b44f6a82ea3325d2745c92bf"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/geometry/kernel.ts",
      "sha256": "4d757058b921dfa2ec5f56d2e5e6f6d83742649f45ac6745b14ca888bfa1c54f"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/geometry/math.ts",
      "sha256": "b8e513f280c1b84eb6909aa00bbde3346ae417c42efeaf32d222922e9cd7f339"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/geometry/regions.ts",
      "sha256": "ac8cf80ce427306692a19148f91f64789c48355b8e33952be1099cc29b4930cc"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/index.ts",
      "sha256": "4bcdf8d331a84bf919214b29a960811e86dca404001b538843d89cf1325e580b"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/language/lexer.ts",
      "sha256": "27b4c06b38085aec00930852a0288887a74818d366342b0845ea32cffd66b2d5"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/language/parser.ts",
      "sha256": "1891d020779396d4144c71f07135642dc0b7c08b3cc09e53cb99814ded7c9c52"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/LICENSE",
      "sha256": "ee01e7768f15f390f3a805dea75182849ceb28b9fd51acc01eb6b907bd501411"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/README.md",
      "sha256": "e0d3ca5fed521c007baf621ad63a32ac001006631032fbe773decd081c4565ac"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/render/layout.ts",
      "sha256": "4ed19f26ccd6afe7b05e78fb1d5f1726b4d3dafc716d846d2963b54e12e7d790"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/render/svg.ts",
      "sha256": "c0f7050ae2a247b8336e141ece934e9b7d8dea511fca3986ae0a8673537fb27f"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/runtime/evaluator.ts",
      "sha256": "4e19e2e7d7bd4cc4daf2d09a4b735ddbd6f1300ecbd78a4055a37db2c4421f70"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/runtime/styles.ts",
      "sha256": "0cf9601277005f04e8097a1510b1b6bd8158caeebbb50cc8688e2fa1f4846090"
    },
    {
      "path": "frontend/src/vendor/geometry-dsl/types.ts",
      "sha256": "13664dff784a9d30474ab15f2b15ba03823d1f454483513959f58214faa1433a"
    },
    {
      "path": "frontend/src/views/admin/AiModelManage.vue",
      "sha256": "02ed90293ace804b02ad91fcf1fcfa6f26fb7a9df09541f78f04c4d97d2d2d76"
    },
    {
      "path": "frontend/src/views/admin/AuditLogs.vue",
      "sha256": "759c3ead61cf4b8f2c3c135209fe2979fc2fd722a5867eb92d4232516da0e4b8"
    },
    {
      "path": "frontend/src/views/admin/CourseLibrary.vue",
      "sha256": "3ecee91024dd602410d6a0abc12b744617508c1d95dd8379c91edbc4aec60f29"
    },
    {
      "path": "frontend/src/views/admin/Dashboard.vue",
      "sha256": "c6680ff2fac2c1dad06c682774115bb7d2842cfdab6fe18a302a01431838ce75"
    },
    {
      "path": "frontend/src/views/admin/GradeManage.vue",
      "sha256": "d52474fea5976fa8715e53b444d6cfd25dc730f9390aecb3fb0121c16e6530d8"
    },
    {
      "path": "frontend/src/views/admin/Grades.vue",
      "sha256": "6787a898f3498d43dc9840422f38efd5e679c0dec765af343ade11e3f589b0a5"
    },
    {
      "path": "frontend/src/views/admin/KnowledgeBase.vue",
      "sha256": "c99795d5c97e9eb1881d8f0437ad5637fd5cc73c52161676d7b88b1c4a4cd25c"
    },
    {
      "path": "frontend/src/views/admin/LessonQuestionBank.vue",
      "sha256": "8a35b4a546bba32d1ade42dfd82a7d61fadfa98b39bc759537215f2f56271626"
    },
    {
      "path": "frontend/src/views/admin/LoginLogs.vue",
      "sha256": "01ce6266e0e8a277d22186f737ff5781440baa590cf67e40c2bd2e0a541675b0"
    },
    {
      "path": "frontend/src/views/admin/ManagementDashboard.vue",
      "sha256": "729bb38522fd5e3d7df22f093dc8c8defe6e5846105f85b71e1b5c4d7fc8bd54"
    },
    {
      "path": "frontend/src/views/admin/Models.vue",
      "sha256": "8357fcdafcb504d415191f249663664918ee3f92573298014bb6d0cbd52f7067"
    },
    {
      "path": "frontend/src/views/admin/ProductAnalytics.vue",
      "sha256": "00542c70dc2af8a37dc2c1f718859d60c3ec046a3b8791eb8df3066322d9698e"
    },
    {
      "path": "frontend/src/views/admin/ProductUsageUsers.vue",
      "sha256": "e939f820cee16db19c22640a27295de1e7bd4cfc7b8b62b97a850130207d019e"
    },
    {
      "path": "frontend/src/views/admin/ProjectsAdmin.vue",
      "sha256": "642cfe1bd13e86573dde2810c294dc449ed75d755e94be8b7c01d61928e4a924"
    },
    {
      "path": "frontend/src/views/admin/Prompts.vue",
      "sha256": "8dd7d4bfbd2d1e423ffd66a61049daba0e6e3167cb03c06eb81714acb3cc196f"
    },
    {
      "path": "frontend/src/views/admin/Questions.vue",
      "sha256": "51a75e75a19ab219ab966ab1b410b380a9783e5512eabee5787dcf1a2929d454"
    },
    {
      "path": "frontend/src/views/admin/Roles.vue",
      "sha256": "4c6188d277df96b17f253c945e61b9fd8e95ae829cedc8546e197e07753c60da"
    },
    {
      "path": "frontend/src/views/admin/Settings.vue",
      "sha256": "1a72cd2b27336100ea577593346b22255ec6f23f2330d8cf338de2eaf5d399f8"
    },
    {
      "path": "frontend/src/views/admin/SubjectManage.vue",
      "sha256": "a503a226699f808cd51406fe2a0ec2817781768bdabff8014abeb9accb0fea7d"
    },
    {
      "path": "frontend/src/views/admin/Subjects.vue",
      "sha256": "0feccf7c68fdaa655d4c1b5d47b7135344d4e91bdcbd604693aa750b635fd9ef"
    },
    {
      "path": "frontend/src/views/admin/TextbookKnowledgeReview.vue",
      "sha256": "77c7d9ed37dd8b4ee51c920a1232d8d3eff6de8c4e66a92e7c8d83ccc0732d6a"
    },
    {
      "path": "frontend/src/views/admin/TextbookManage.vue",
      "sha256": "7ba4c34b0b1201ed3252e50655b1f18ae6bc4eb7df64a3a933855d98653e741e"
    },
    {
      "path": "frontend/src/views/admin/Textbooks.vue",
      "sha256": "8cdf585eba41231d18acad5914481227ddbcc38c6724ea88da33033d6efeacee"
    },
    {
      "path": "frontend/src/views/admin/Tokens.vue",
      "sha256": "1d615c0741281e77e6ac828242a1fb219aadb1dba633427f94be681c274a2f28"
    },
    {
      "path": "frontend/src/views/admin/TutorFeedbackReview.vue",
      "sha256": "2297c44c75e9cdf2d37d7d513d7689a265f7e616dd91535fff406e25f2b36fd5"
    },
    {
      "path": "frontend/src/views/admin/Users.vue",
      "sha256": "6d0f1456954ddbe437c1ef232854c276b6532a8c4b14f499c1c68e00e7495b95"
    },
    {
      "path": "frontend/src/views/admin/VocabularyDemo.vue",
      "sha256": "55ae64dbd840af813ff4ec6f231de143418fafaca3404a3a4247f4510ace2332"
    },
    {
      "path": "frontend/src/views/admin/VocabularyManage.vue",
      "sha256": "b01b3e6f4f683ff8b605d483b1f35192bda71708cb09bd2115a9e96d07aad1c0"
    },
    {
      "path": "frontend/src/views/auth/AdminLogin.vue",
      "sha256": "efe186099c4264fd34190b62e4efa07014fec323e9ad2037b18643efafbf0a9d"
    },
    {
      "path": "frontend/src/views/auth/components/AgreementCheck.vue",
      "sha256": "dcd3e75c1fecaee13689d2dfa91b0b3eba46366353bb65982b91d9b3fe137029"
    },
    {
      "path": "frontend/src/views/auth/components/AuthRoleArt.vue",
      "sha256": "744acb9f106b3d032b015b5391fa8ac9559fec6b2da14d75cbe6c69194cbd80e"
    },
    {
      "path": "frontend/src/views/auth/components/PasswordLoginForm.vue",
      "sha256": "0998f2446d6aa7901e5a0138cdc8f0e410ec1caa5eb55778c21ac388f2d4fb6d"
    },
    {
      "path": "frontend/src/views/auth/components/RegisterRoleSelector.vue",
      "sha256": "698c8e46bf183446d16559ccec16c87c69f5fedf74e629ee530ae3ebb1bb6143"
    },
    {
      "path": "frontend/src/views/auth/components/RoleSelector.vue",
      "sha256": "d6e7dcb376060540aff9daae7e9e321cc4b02b416a1488d310b766528c621858"
    },
    {
      "path": "frontend/src/views/auth/components/StudentRegisterForm.vue",
      "sha256": "da5aaccf59cfb86176eb9dbad1036cbf54f3b03dfd3584d20eb08fdde871de86"
    },
    {
      "path": "frontend/src/views/auth/components/TeacherRegisterForm.vue",
      "sha256": "d957bc5118310deb04f9e275ae5337805952b8d450052c1da2969c889f7351f3"
    },
    {
      "path": "frontend/src/views/auth/login.vue",
      "sha256": "37ad1765be6481a6d7f03f01622bdd4d65ff8a4d0e38fc192dd6a15956e49719"
    },
    {
      "path": "frontend/src/views/auth/register.vue",
      "sha256": "95bcebc1a7a1d26cadfd8b5887fee0c5929e015c9fb498dcc511382e6ae471d8"
    },
    {
      "path": "frontend/src/views/error/NotFound.vue",
      "sha256": "5ef1b8fdafbadef7d844398ef937848d746954311d0add9e330cbebb49a7f5c7"
    },
    {
      "path": "frontend/src/views/landing/homeCoachLayout.css",
      "sha256": "0e0a6aed020c142434962c7faced15c001aee9a0e231ec0449bf6ce8520c25f6"
    },
    {
      "path": "frontend/src/views/landing/HomeCoachLoginDialog.vue",
      "sha256": "7fefc7be7f982e59f6c020d38737a23bf43a0852bb36b38da805a640d4a48380"
    },
    {
      "path": "frontend/src/views/landing/HomeNavigation.vue",
      "sha256": "b81bfb49fcb44b89cb40b964cd04a691ccbb1e411530e046f56fdb53542b27a0"
    },
    {
      "path": "frontend/src/views/landing/homeWrongbookExamples.ts",
      "sha256": "bd8e5093a536813899e77bcc4ade64920574126cdc522a4f51740cc3b472a3e4"
    },
    {
      "path": "frontend/src/views/landing/index.vue",
      "sha256": "f26f967b36166a40dc5fa9e792bcfa5f80021f6f75b2014da6f56d67691e84cb"
    },
    {
      "path": "frontend/src/views/parent/CollaborationReminders.vue",
      "sha256": "2ba41b9efd5b04262f0d3f1d9816635ffb101ce81a25a607d3242c9dbf41d552"
    },
    {
      "path": "frontend/src/views/parent/Dashboard.vue",
      "sha256": "679dce26e2e6eeb00fd6ef4a85c9375e1e6d06a10143f8f266345b46dfd11278"
    },
    {
      "path": "frontend/src/views/parent/LearningReportDetail.vue",
      "sha256": "f411914755c0c3a17526f106816becd9a42b2001df062024c3eb94a6a725bfe0"
    },
    {
      "path": "frontend/src/views/parent/Notifications.vue",
      "sha256": "f2775613592dc96914e460a7dd06aade127bd2d825fe15fcf04d6a52a333ebe1"
    },
    {
      "path": "frontend/src/views/parent/PracticeReport.vue",
      "sha256": "e561a306fd69f47009b757631acb37b55fac97322b1fa902d6618dbd3faee745"
    },
    {
      "path": "frontend/src/views/parent/Profile.vue",
      "sha256": "6ea3fd3a3679d9360a748debf3e9c57d65ecde29a203d95dc52e57c175e15e0e"
    },
    {
      "path": "frontend/src/views/parent/ProgressReport.vue",
      "sha256": "b66aa51e278ec767b76fee26e18a454eb9dc35e93e98e54316873455bf29a050"
    },
    {
      "path": "frontend/src/views/parent/Report.vue",
      "sha256": "679dce26e2e6eeb00fd6ef4a85c9375e1e6d06a10143f8f266345b46dfd11278"
    },
    {
      "path": "frontend/src/views/parent/WrongBook.vue",
      "sha256": "ba85f197faa3b3c12aef656c0594c924f669068cc22459245cd29254ddfa7ebd"
    },
    {
      "path": "frontend/src/views/prototype/AiAssessmentDemo.vue",
      "sha256": "22eef884a17d5077b9da85863e9d9d94d34bbc1ab4ce8e319d5ee8eed5df766a"
    },
    {
      "path": "frontend/src/views/prototype/AiQuestionBankConversationDemo.vue",
      "sha256": "4c2553765d423af74faf7fc89c477b9f1e432ebe6dd9c1e112adb50182a8be6a"
    },
    {
      "path": "frontend/src/views/prototype/CourseLearningWorkspaceDemo.vue",
      "sha256": "6f367b30a4e095d36fb24d0c239cbeb4a530d2ed798f43b14256c4add14b1d2a"
    },
    {
      "path": "frontend/src/views/prototype/Grade8LearningCoachFlowPrototype.html",
      "sha256": "e9f5b71ed2047c7723705e787f84cc52f9ff495d11943d82d384cc4096ef6be8"
    },
    {
      "path": "frontend/src/views/prototype/KnowledgeLearningEntryDemo.vue",
      "sha256": "2e8ad442f55bf60ea2588c2d6b80bef8c39e8f4ec2d249854daf377f5f543230"
    },
    {
      "path": "frontend/src/views/prototype/LearningCoachDemo.vue",
      "sha256": "b6129ae04a13c98d0b5ad42051b764dc0de228231385d1c1e1e8d77961b5d0a7"
    },
    {
      "path": "frontend/src/views/prototype/LearningHomeDemo.vue",
      "sha256": "99582c094840ec6f8379124ec26da22d19ceaa5b8afc40555c363edb9cfc7e69"
    },
    {
      "path": "frontend/src/views/prototype/TestCenterPreview.vue",
      "sha256": "4e02a3d035d550bd254b830d7e928b95843fe5cc53c27cdc231fef806544fde7"
    },
    {
      "path": "frontend/src/views/prototype/UiComponentsPreview.vue",
      "sha256": "1f5311e2115d3f70827bee2914422675ad9986fbbfa5a30ee51616a4cf0eeca2"
    },
    {
      "path": "frontend/src/views/prototype/VocabularyCoachDemo.vue",
      "sha256": "ef001c0afddb39136e295c4f9069c633834f8ad9dbec4428868f78ff97e3bdaf"
    },
    {
      "path": "frontend/src/views/prototype/VocabularyCoachHomeDemo.vue",
      "sha256": "15545b7dfd9f812a9fac1951313b6adb34360b96fda8e520b87117436d88e385"
    },
    {
      "path": "frontend/src/views/prototype/VocabularyCoachIntegratedDemo.vue",
      "sha256": "57c6356668aebef5a76142cc766eb665685bafcaf3b6cd5db2837ead409290c9"
    },
    {
      "path": "frontend/src/views/prototype/VocabularyListPreview.vue",
      "sha256": "2556b7199e46aab1d1be8c7311401e2352dc82aee1bef5431ce4142d76a9dd78"
    },
    {
      "path": "frontend/src/views/student/AiTeacher.vue",
      "sha256": "23fdff7d4511ba35fbd7e72c87a9783cdc2e7c089a738fbd49dc2020a88638c2"
    },
    {
      "path": "frontend/src/views/student/AiTeacherV2.vue",
      "sha256": "cd3350d0ede58d77520a33929ce7141788709df033f73886ffcb484a097471ae"
    },
    {
      "path": "frontend/src/views/student/aiTeacherWorkspace.css",
      "sha256": "e0bfb3ccad608003967a0616cf9e6d91374ec4a02013e180384e6355395fd1f2"
    },
    {
      "path": "frontend/src/views/student/coach-connection.ts",
      "sha256": "f410e5e2ea789fdd3db01fe26452bf194606cef9f402245f4d1b4e9449b74968"
    },
    {
      "path": "frontend/src/views/student/coach-preview.ts",
      "sha256": "cdf8ce2f3d8aceed926837a16c0a862104f2433e17ec018cea3375fb67707b69"
    },
    {
      "path": "frontend/src/views/student/coachWelcomeTasks.ts",
      "sha256": "fc382c864cbca63731863de354a97784aac1ea3307dae905ee0bba9b8b3f8d38"
    },
    {
      "path": "frontend/src/views/student/CollaborationReminders.vue",
      "sha256": "ced4d7338cd199678eac47e7acefa625cf5bcd870bad7a044a8ccc4f8dddfdf0"
    },
    {
      "path": "frontend/src/views/student/components/CoachConversationHelp.vue",
      "sha256": "e482b4b479e4f8fd9671f17c7dc55348a1126b78780954054fd072b3dfbd2b24"
    },
    {
      "path": "frontend/src/views/student/components/LearningProjectEditor.vue",
      "sha256": "4db964e5345f08f02ce29bef6f72a05e618c2f7524a030d6dbf0142c40a4075b"
    },
    {
      "path": "frontend/src/views/student/components/LearningSidebarMenu.vue",
      "sha256": "fa9faf122b17da30112f95fd4ce8330d1c7601ec232845b0981edd560776a914"
    },
    {
      "path": "frontend/src/views/student/components/LessonAnimationPlayer.vue",
      "sha256": "be65caae480d62fdce5dd61e5e5d3e381cef6e77539c22e0bff43a8cf8bd5ec5"
    },
    {
      "path": "frontend/src/views/student/components/LessonFiveStepQuizFlow.vue",
      "sha256": "21f7f2250dbc6c90d5db3b78475b5644429f1da1bbbf5a11afb9f4edd677d5db"
    },
    {
      "path": "frontend/src/views/student/components/NotebookCreateDialog.vue",
      "sha256": "1314ea000e97b54592816ebcec2c7fe5175ef4a95c67cd95c971ef05db20ad79"
    },
    {
      "path": "frontend/src/views/student/components/WrongQuestionGeometryDiagram.vue",
      "sha256": "8756449fb2979fdbc1633162e75332fafccce759dc24fd8da6d203c01eb32120"
    },
    {
      "path": "frontend/src/views/student/components/WrongQuestionKnowledgeTags.vue",
      "sha256": "3e2cc30618863c805589479953b8a51a1f711f5bd73a4176892c0ec9c8ae2bcd"
    },
    {
      "path": "frontend/src/views/student/components/WrongQuestionLearningHistory.vue",
      "sha256": "4d8f93cc3b75c30db395062ceb2d61c887264fe1d39c189a7090a9901e7a24c0"
    },
    {
      "path": "frontend/src/views/student/components/WrongQuestionSourceImage.vue",
      "sha256": "02bc4150529b011f02ab872cd754f24ccdf02eee347c8c59f1f0251d5777b0ae"
    },
    {
      "path": "frontend/src/views/student/components/WrongQuestionThumbnail.vue",
      "sha256": "d4922ee2262cc063671e518d06f664e2088e5bf76b3dbcb4459fe6199f7eb9bb"
    },
    {
      "path": "frontend/src/views/student/components/WrongQuestionUploadDialog.vue",
      "sha256": "ea61a0a0fc0704ad13ebe6b4a3d34cf7289342184ada642621f64dfe2a56978f"
    },
    {
      "path": "frontend/src/views/student/CourseCoach.vue",
      "sha256": "e99580e6310b076897e71d6ec6500b2c6a4ee6d09f7dce8298e7d859d55e8344"
    },
    {
      "path": "frontend/src/views/student/CourseDetail.vue",
      "sha256": "77444863a772a737f332316706b2edcbcd7fe9e85814e0cb413fb00a4cafc2c8"
    },
    {
      "path": "frontend/src/views/student/Courses.vue",
      "sha256": "5134eb814ab26e1b626bd7fd507bc238276bc98983282074ab58185801f88818"
    },
    {
      "path": "frontend/src/views/student/Dashboard.vue",
      "sha256": "bea013d866ea9f7e1e4898d4cc0c39711118c103e1295cc08ea21c14b0b40527"
    },
    {
      "path": "frontend/src/views/student/DesktopPhotoStudy.vue",
      "sha256": "4cc0da579817ebd425fd541fea9540b07e5daaa6ca991fc99d4b25dcd7a5856d"
    },
    {
      "path": "frontend/src/views/student/LearningCourseDetail.vue",
      "sha256": "4e42b532021e90e412d5827bd9ebdd1743a0767648e5e3c2d4d0d5de768ff92c"
    },
    {
      "path": "frontend/src/views/student/LearningCourses.vue",
      "sha256": "48714a565b36fadb40998f6b3b4961e5ab0f6ac22b3ac9ded7b5a08c398018a6"
    },
    {
      "path": "frontend/src/views/student/LearningLesson.vue",
      "sha256": "8d4ca6fd6282d81b2ac117ef15c91b0107424235da9934e4fd1f86773a4988f1"
    },
    {
      "path": "frontend/src/views/student/LessonFiveStep.vue",
      "sha256": "2aaf41a189096ffb3e9483688ef95d05caa3e50679bd488cf7a992616543c9de"
    },
    {
      "path": "frontend/src/views/student/LessonPractice.vue",
      "sha256": "52e346bf88f1cdd0ea1fa74be5d4441fce3831a54fb8c2714be5a677702f7ed2"
    },
    {
      "path": "frontend/src/views/student/LessonReading.vue",
      "sha256": "5221a21689584ffbc868cb20d32f21368fd4632f38c11fbf98d09bbf0967f758"
    },
    {
      "path": "frontend/src/views/student/LessonView.vue",
      "sha256": "5950a28e4d230f77d2a1a41fbc67b138548855f503f65ddf1f62a9fe12d11853"
    },
    {
      "path": "frontend/src/views/student/mobileCoach.css",
      "sha256": "9e58fd91f6c445a77563818e070a84190ac8f92115dd1c57ec1c978c3cf8337a"
    },
    {
      "path": "frontend/src/views/student/MobileTools.vue",
      "sha256": "078956cd7a436fb87d1c10ad9880aef5468a2ffe1a1838cb8e902c8e28153194"
    },
    {
      "path": "frontend/src/views/student/Notifications.vue",
      "sha256": "5f463d6a2c67fd954d62132453a7f130eea78e63164860634ddbc8d3d03007be"
    },
    {
      "path": "frontend/src/views/student/PaperAssessmentReview.vue",
      "sha256": "c47c1d45ecaf47f451ce76b0124fba117f0224ce6bb0f3ed8e3cd3a7229b98c5"
    },
    {
      "path": "frontend/src/views/student/PaperAssessmentUpload.vue",
      "sha256": "f9a1cde735e46cbaaf63098361aa8209acf802fa772769357827072f6d9474ce"
    },
    {
      "path": "frontend/src/views/student/PhotoSessionCoach.vue",
      "sha256": "d72a600174a5ace4e06cf4697ce29d6c0ab295b93141bd422e8bae7d296ea2ed"
    },
    {
      "path": "frontend/src/views/student/PhotoSessionStudy.vue",
      "sha256": "02cca2b591ebd068b4077cb7fbac06a99f845f6fb8a906bc2b56eb19c50f6496"
    },
    {
      "path": "frontend/src/views/student/PhotoStudy.vue",
      "sha256": "6058275b499ced795ae0afc72c6fca1645107f03d6265bf35f8c23b2f841720b"
    },
    {
      "path": "frontend/src/views/student/PhotoStudyEntry.vue",
      "sha256": "abeb8d4190bba0e7080054b3b0063a65eb4a1c2e8e1afd10e09a9f7cc4fe5646"
    },
    {
      "path": "frontend/src/views/student/PlaceholderPage.vue",
      "sha256": "80dd323f028fa2b9db0efa5571d90b2f244fd9d15cd3aadb81e3253286bb6bf5"
    },
    {
      "path": "frontend/src/views/student/Practice.vue",
      "sha256": "0ac872144b3d1c036f04fa4a5914437e1e970ce108503681860700ddb509506a"
    },
    {
      "path": "frontend/src/views/student/Profile.vue",
      "sha256": "6d7a5bb784e344c52b56c03baf25d1e79139c46007d0ab205eb7fb9f8bf08f63"
    },
    {
      "path": "frontend/src/views/student/QuestionLearningTheme.css",
      "sha256": "adcaa2041ce19ad2cd4f32f03cef3ce9bdeab68ec983063ffbd4a12f800b1eaf"
    },
    {
      "path": "frontend/src/views/student/Report.vue",
      "sha256": "3db7c1eecc3d750a3033d14e896eb7e77c7e21d5299bad01153673ef774f63a1"
    },
    {
      "path": "frontend/src/views/student/SelfDirectedLearning.vue",
      "sha256": "f7f9d2ce27975dc2b82e772d5844e8320c8cf8943d2e53e5213339577efda920"
    },
    {
      "path": "frontend/src/views/student/SmartPractice.vue",
      "sha256": "bf5c5728bb2f4b4e0cc3e46569c0586fcd7500c175f995877b6d3514af9a9b11"
    },
    {
      "path": "frontend/src/views/student/SpecialPractice.vue",
      "sha256": "00c60aafba9159839e50e23467e044b1e7da8cc41b6e7ce029e887f7c06a4a8f"
    },
    {
      "path": "frontend/src/views/student/StudyAnalysis.vue",
      "sha256": "4e3a2d6fa5ca0c05b6c3feca23e1ddf5e1ca395ec67baab78ed6517d754f44a5"
    },
    {
      "path": "frontend/src/views/student/StudyRecords.vue",
      "sha256": "9df5f62e50687d87cb4d794d221d02baebd8585715935dabe0746b93d40225d5"
    },
    {
      "path": "frontend/src/views/student/SyncPractice.vue",
      "sha256": "d617b0a50c93473bdf134b1864ff6a913df96459ea8593bc695cb8d7b01fdf70"
    },
    {
      "path": "frontend/src/views/student/TestCenter.vue",
      "sha256": "7c7836158c54834f762a2a269bb57b48ee6926acb9b58b79abc0cc4dd962737b"
    },
    {
      "path": "frontend/src/views/student/VocabularyCoach.vue",
      "sha256": "8af4eeb7fed1121d019b73dd7695cf2c594092dfa586bdfd1b30dc16809d0d39"
    },
    {
      "path": "frontend/src/views/student/wrong-question-coach-workspace.css",
      "sha256": "2848bf98e61eed5df789b5ef63d82f2d3be97976f6a023834f4ca019df658756"
    },
    {
      "path": "frontend/src/views/student/WrongBook.vue",
      "sha256": "f143585eb275f2be8606e0b2f3ddb712b469ec5a493a10c31d2916e9be08ce4a"
    },
    {
      "path": "frontend/src/views/student/WrongQuestionCoach.css",
      "sha256": "22ca101c755227320d50fb34e95f9f56da78780f4cd372d24aa59c6d0492dd50"
    },
    {
      "path": "frontend/src/views/student/WrongQuestionCoach.vue",
      "sha256": "4e128abf9dac5843c74801c5957c32a5d60d9d02fd39675c832acdf3d4cde78c"
    },
    {
      "path": "frontend/src/views/teacher/Analytics.vue",
      "sha256": "378086f5a60ad8b0f02c28c26e67a22ca6a6f3063e1703d61d6b818f42e53840"
    },
    {
      "path": "frontend/src/views/teacher/Classes.vue",
      "sha256": "e375ff3f051b1d5faf7bef52cd54b451a7680d05ddf78470480d1657d88fd44d"
    },
    {
      "path": "frontend/src/views/teacher/CollaborationReminders.vue",
      "sha256": "9ca4df4da7c142369d6a849a925c22a6bfdf48f6760a1f391fa6f7ca1527c57f"
    },
    {
      "path": "frontend/src/views/teacher/Dashboard.vue",
      "sha256": "7f903d25b07d2d599bb57e0f37bfb3abdc65556348aacccb12f0674f7af69ef0"
    },
    {
      "path": "frontend/src/views/teacher/KnowledgeBase.vue",
      "sha256": "167826783111daf2030c1b0e5a819caec63729fead493e63e20bff177f0993cf"
    },
    {
      "path": "frontend/src/views/teacher/MyClasses.vue",
      "sha256": "2ef1f4fe98d2afa40f1fccee0aaeee9a83e48606140e412d494e0e76d1c49c3a"
    },
    {
      "path": "frontend/src/views/teacher/PaperAssessments.vue",
      "sha256": "6702bcf819620ce20ca1ee80ff045ac2be24806bff4259a16cf05c81466dc019"
    },
    {
      "path": "frontend/src/views/teacher/Profile.vue",
      "sha256": "bcb8362020ea4051646e45ffb04d5206e3e1b64229604cbbeb5e82fb6da01f58"
    },
    {
      "path": "frontend/src/views/teacher/Projects.vue",
      "sha256": "c58312cf62e8a7ea2b63efc0c29a2147a6199f2f7ed604922deab5333d0518bb"
    },
    {
      "path": "frontend/src/views/teacher/Prompts.vue",
      "sha256": "5c11540c64447f86ca657975628d47a8eb9b39eb36b9f9bf5e2f1e3b2e5faffa"
    },
    {
      "path": "frontend/src/views/teacher/ReviewDetail.vue",
      "sha256": "51aa5acb4e29d51ec15327e8ad7940f685e8311df0894bcb3e55dc8629798a4f"
    },
    {
      "path": "frontend/src/views/teacher/Reviews.vue",
      "sha256": "989bb920f4d2a45019afbe1aa95c16fa1a2b697e0a6c0aff4641b4bb7332ad7a"
    },
    {
      "path": "frontend/src/views/teacher/Students.vue",
      "sha256": "e4099f5624ddb293f5f5fe396402b83cb6f8bf90fe789783a413d11c365b5e46"
    },
    {
      "path": "frontend/src/views/teacher/TaskRecovery.vue",
      "sha256": "742944779bfbe9ace39d56b60f2fa974fab4582f8efe4878d0f0897a4da08f55"
    },
    {
      "path": "frontend/src/views/teacher/Tasks.vue",
      "sha256": "031885600d9da42fae1fe52112b97a01e3a744d760d6ead8a8e40d273ee0307e"
    },
    {
      "path": "frontend/src/views/teacher/TestManagement.vue",
      "sha256": "589f9cf75158a075d9963aec40e6eb353cee61b76504beaa5a71c604601b2183"
    },
    {
      "path": "frontend/src/views/teacher/WholePaperBatches.vue",
      "sha256": "946a932c92604db92b964019e9cfc812b462955c041b332605db9fd87a495803"
    },
    {
      "path": "frontend/tsconfig.json",
      "sha256": "69cf35d1ee7dc6917c93da146297bdb2fa54fc7de691cdf2851412afffbab519"
    },
    {
      "path": "frontend/tsconfig.node.json",
      "sha256": "a15b1627104f20696a152c602c056bf41c4892e4e72729262e42f05519d75576"
    },
    {
      "path": "frontend/vite.config.ts",
      "sha256": "a58c8396f16a261f9e3acbb23c064b9550971b5be52079238f5ed2a8d43c25d2"
    }
  ],
  "changed": [],
  "fixtureFiles": [
    {
      "path": "browser-paint.mjs",
      "sha256": "b7e751917b9167300a80626a9599af57dcbfbdc1eb40a92b2210c5537a4f4e50"
    },
    {
      "path": "browser-paint.test.mjs",
      "sha256": "c67512270fb3c3e8f206687011878b5a1c84740706eef5533ca003b621ee861b"
    },
    {
      "path": "browser.mjs",
      "sha256": "0be00cef4cd9fdccce3ca1dc4fda36dc64d1e4789fc5395d142d2c3a7dddc61d"
    },
    {
      "path": "cases.json",
      "sha256": "c1b36f6b173f19333068c476d94b5e31f122d3a3524ce286a5d006c0ee917433"
    },
    {
      "path": "freeze-snapshot.mjs",
      "sha256": "8631d44e48dce709e87505dcc4f8c05c9acbfba19179c0a0b5f36242a67b70bd"
    },
    {
      "path": "instrumentation.cjs",
      "sha256": "f3e570e04c92e270eb79f045fac70ccaca3343c35012083a7b7be30e13bac657"
    },
    {
      "path": "isolated.sh",
      "sha256": "5f0ae48e6c1172f47387ae10ab4b01a7d868d4e649a45ad43f69b1db09d33fd8"
    },
    {
      "path": "model-observer.cjs",
      "sha256": "e3d2e81a0d24362afb645de2a62288704163041fc8e55e2e07cd3e4d988616e6"
    },
    {
      "path": "model-observer.test.cjs",
      "sha256": "bdbc22a5015097cf8fe64f7b3fc3fad55fe6d57871a8eb002cfb23a143314289"
    },
    {
      "path": "prepare-snapshot.mjs",
      "sha256": "7a660dcbe91c88792329678912e470f14e484af910ce104f8c180df6819cf81e"
    },
    {
      "path": "quality.mjs",
      "sha256": "f74c6c96ee9626b76f825125a53c943f8d720e9f8d8c37c10e9867fec2b81e84"
    },
    {
      "path": "reference-answer-audit.mjs",
      "sha256": "83999605b9c5d86c95adccaca8f32d1a735ff965340be9ccf6bddb3d6f53e06b"
    },
    {
      "path": "server.ts",
      "sha256": "5edd47420dbadf89254bbd6019874b046a2b2a4179a043783f98721aed54f149"
    },
    {
      "path": "smoke.mjs",
      "sha256": "61958f5756d804dcaf999f06c34e02a5924ff1994469953a2c5e7b145234fd91"
    }
  ]
}
```

### B/C manifest 元数据与夹具差异（派生；files 与 A 完全一致）

<!-- evidence:snapshot-manifest-bc-metadata bytes:4749 sha256:8f2f57aea7ce4d8dcca64f1a1d4976469e360b8ea95b5a3ba60f437c1f8b054c -->
```json
{
  "B": {
    "originalFileSha256": "333264e79e6dc5b6d3b2da1d17b0e1a2ee404d493e5e0129d63f9a343709254e",
    "filesExactlyEqualA": true,
    "scope": "Unmodified formal product source; no prototype source/HTTP/state adaptations. Synthetic authentication, model-config boundary and passive instrumentation are fixture-only.",
    "originalRoot": "/private/tmp/xiangyang-v12-retest-70d3f5bd",
    "changed": [],
    "fixtureFiles": [
      {
        "path": "browser-paint.mjs",
        "sha256": "b7e751917b9167300a80626a9599af57dcbfbdc1eb40a92b2210c5537a4f4e50"
      },
      {
        "path": "browser-paint.test.mjs",
        "sha256": "c67512270fb3c3e8f206687011878b5a1c84740706eef5533ca003b621ee861b"
      },
      {
        "path": "browser.mjs",
        "sha256": "dc791b977a6c5b960061c3f985b308c67527087474f46cec55b47aef6f5839b8"
      },
      {
        "path": "cases.json",
        "sha256": "c1b36f6b173f19333068c476d94b5e31f122d3a3524ce286a5d006c0ee917433"
      },
      {
        "path": "freeze-snapshot.mjs",
        "sha256": "8631d44e48dce709e87505dcc4f8c05c9acbfba19179c0a0b5f36242a67b70bd"
      },
      {
        "path": "instrumentation.cjs",
        "sha256": "f3e570e04c92e270eb79f045fac70ccaca3343c35012083a7b7be30e13bac657"
      },
      {
        "path": "isolated.sh",
        "sha256": "5f0ae48e6c1172f47387ae10ab4b01a7d868d4e649a45ad43f69b1db09d33fd8"
      },
      {
        "path": "model-observer.cjs",
        "sha256": "e3d2e81a0d24362afb645de2a62288704163041fc8e55e2e07cd3e4d988616e6"
      },
      {
        "path": "model-observer.test.cjs",
        "sha256": "bdbc22a5015097cf8fe64f7b3fc3fad55fe6d57871a8eb002cfb23a143314289"
      },
      {
        "path": "prepare-snapshot.mjs",
        "sha256": "7a660dcbe91c88792329678912e470f14e484af910ce104f8c180df6819cf81e"
      },
      {
        "path": "quality.mjs",
        "sha256": "f74c6c96ee9626b76f825125a53c943f8d720e9f8d8c37c10e9867fec2b81e84"
      },
      {
        "path": "reference-answer-audit.mjs",
        "sha256": "83999605b9c5d86c95adccaca8f32d1a735ff965340be9ccf6bddb3d6f53e06b"
      },
      {
        "path": "server.ts",
        "sha256": "5edd47420dbadf89254bbd6019874b046a2b2a4179a043783f98721aed54f149"
      },
      {
        "path": "smoke.mjs",
        "sha256": "61958f5756d804dcaf999f06c34e02a5924ff1994469953a2c5e7b145234fd91"
      }
    ]
  },
  "C": {
    "originalFileSha256": "0454edc2a5d44c63d15439585ace3ee06fbc24e934758db7172784002484d093",
    "filesExactlyEqualA": true,
    "scope": "Unmodified formal product source; no prototype source/HTTP/state adaptations. Synthetic authentication, model-config boundary and passive instrumentation are fixture-only.",
    "originalRoot": "/private/tmp/xiangyang-v12-retest-70d3f5bd",
    "changed": [],
    "fixtureFiles": [
      {
        "path": "browser-paint.mjs",
        "sha256": "b7e751917b9167300a80626a9599af57dcbfbdc1eb40a92b2210c5537a4f4e50"
      },
      {
        "path": "browser-paint.test.mjs",
        "sha256": "c67512270fb3c3e8f206687011878b5a1c84740706eef5533ca003b621ee861b"
      },
      {
        "path": "browser.mjs",
        "sha256": "0be00cef4cd9fdccce3ca1dc4fda36dc64d1e4789fc5395d142d2c3a7dddc61d"
      },
      {
        "path": "cases.json",
        "sha256": "c1b36f6b173f19333068c476d94b5e31f122d3a3524ce286a5d006c0ee917433"
      },
      {
        "path": "freeze-snapshot.mjs",
        "sha256": "8631d44e48dce709e87505dcc4f8c05c9acbfba19179c0a0b5f36242a67b70bd"
      },
      {
        "path": "instrumentation.cjs",
        "sha256": "f3e570e04c92e270eb79f045fac70ccaca3343c35012083a7b7be30e13bac657"
      },
      {
        "path": "isolated.sh",
        "sha256": "5f0ae48e6c1172f47387ae10ab4b01a7d868d4e649a45ad43f69b1db09d33fd8"
      },
      {
        "path": "model-observer.cjs",
        "sha256": "e3d2e81a0d24362afb645de2a62288704163041fc8e55e2e07cd3e4d988616e6"
      },
      {
        "path": "model-observer.test.cjs",
        "sha256": "bdbc22a5015097cf8fe64f7b3fc3fad55fe6d57871a8eb002cfb23a143314289"
      },
      {
        "path": "prepare-snapshot.mjs",
        "sha256": "7a660dcbe91c88792329678912e470f14e484af910ce104f8c180df6819cf81e"
      },
      {
        "path": "quality.mjs",
        "sha256": "f74c6c96ee9626b76f825125a53c943f8d720e9f8d8c37c10e9867fec2b81e84"
      },
      {
        "path": "reference-answer-audit.mjs",
        "sha256": "83999605b9c5d86c95adccaca8f32d1a735ff965340be9ccf6bddb3d6f53e06b"
      },
      {
        "path": "server.ts",
        "sha256": "5edd47420dbadf89254bbd6019874b046a2b2a4179a043783f98721aed54f149"
      },
      {
        "path": "smoke.mjs",
        "sha256": "61958f5756d804dcaf999f06c34e02a5924ff1994469953a2c5e7b145234fd91"
      }
    ]
  }
}
```

## 证据文件与原始文件哈希总表

<!-- evidence:run-inventory bytes:5934 sha256:78a7ae80ee4e6c9c578a298752ff4702e86b45ea815002d547654c406ea10eef -->
```json
[
  {
    "label": "A",
    "run": "2026-10-07T13-46-37Z-browser",
    "sourceCommit": "70d3f5bd27497461664aa78d753f7e9ce41e4c10",
    "plannedAttempts": 23,
    "actualAttempts": 23,
    "passed": 22,
    "failed": 1,
    "modelCalls": 78,
    "modelFailures": 0,
    "phaseCounts": {
      "coaching": 22,
      "independent_reference": 27,
      "source_recognition": 29
    },
    "originalFiles": {
      "browser-report.json": {
        "bytes": 5099749,
        "sha256": "19a1bdc158e6ad9e0d2a334e5c119304205be282771c07b32f66f9d041f52bf9"
      },
      "observations.json": {
        "bytes": 1538537,
        "sha256": "5d8b58d0ff17ebb67fc39b84481d09a2b267f65b315e8fd5f9c16b527012acf0"
      },
      "independent-audit/full-math-review.json": {
        "bytes": 148212,
        "sha256": "3734e82555b8f5adf2157789c16bab24571fdf1fe3e7c09b6b46787da6ba43bb"
      },
      "independent-audit/trace-audit.json": {
        "bytes": 29161,
        "sha256": "dcbc69970065fc68471123bd4c9ddd61994cc7ffe2386e737bed485049d0c2b4"
      },
      "snapshot-manifest.json": {
        "bytes": 399629,
        "sha256": "047b6a6bfe42a4e309874a05d316fa53cea301db8232354ad62558ced9daeccb"
      },
      "snapshot-integrity-after.json": {
        "bytes": 243,
        "sha256": "53c79f7c764a12845222f2969fd09201b9b5444b075baf5802cedf3c684bd775"
      }
    },
    "derivedBrowserProjection": {
      "bytes": 1358862,
      "sha256": "38b0f69ad0c12e5a849d507283a14bb4f5e6ecf1aae53fdd6771539668eb3eeb"
    }
  },
  {
    "label": "B",
    "run": "2026-10-07T13-57-21Z-browser",
    "sourceCommit": "70d3f5bd27497461664aa78d753f7e9ce41e4c10",
    "plannedAttempts": 1,
    "actualAttempts": 1,
    "passed": 0,
    "failed": 1,
    "modelCalls": 2,
    "modelFailures": 0,
    "phaseCounts": {
      "independent_reference": 1,
      "source_recognition": 1
    },
    "originalFiles": {
      "browser-report.json": {
        "bytes": 187989,
        "sha256": "d3d80cdf650ac6762adf35171313ad40ba9485d9251b1d98d94d07d5c43b535e"
      },
      "observations.json": {
        "bytes": 26984,
        "sha256": "feab677cfefba64e97ede5f6f11ea4d1b0ecd3a4999cf032fe6a9ab0e5031dd7"
      },
      "independent-audit/full-math-review.json": {
        "bytes": 2853,
        "sha256": "67f797781a4d8c0eb6577b9ad49bd8e2a8ae03e25fce25cb8c9ae9bfbd0b1bfe"
      },
      "independent-audit/trace-audit.json": {
        "bytes": 4698,
        "sha256": "52b7e884f188b20c2f2ffe07d638613fdd1aea0e8950c03c674a2b40f780eec9"
      },
      "snapshot-manifest.json": {
        "bytes": 399633,
        "sha256": "333264e79e6dc5b6d3b2da1d17b0e1a2ee404d493e5e0129d63f9a343709254e"
      },
      "snapshot-integrity-after.json": {
        "bytes": 243,
        "sha256": "53c79f7c764a12845222f2969fd09201b9b5444b075baf5802cedf3c684bd775"
      }
    },
    "derivedBrowserProjection": {
      "bytes": 60542,
      "sha256": "f3dc3807078da2f9ba79018be4fdb6c7f66fcfcd35909e3462cac2f0e086d5d2"
    }
  },
  {
    "label": "C",
    "run": "2026-10-07T14-05-13Z-browser",
    "sourceCommit": "70d3f5bd27497461664aa78d753f7e9ce41e4c10",
    "plannedAttempts": 1,
    "actualAttempts": 1,
    "passed": 1,
    "failed": 0,
    "modelCalls": 2,
    "modelFailures": 0,
    "phaseCounts": {
      "independent_reference": 1,
      "source_recognition": 1
    },
    "originalFiles": {
      "browser-report.json": {
        "bytes": 189426,
        "sha256": "b2d6d862b53345ddbad9a4f1db8e114a8a0d2a1e03d0663f42a17a985df9918c"
      },
      "observations.json": {
        "bytes": 28643,
        "sha256": "7569669e8a222c5fb9db7856f6393a37cc4d3ca7bb1d559a8af3dccde16d5f49"
      },
      "independent-audit/full-math-review.json": {
        "bytes": 2717,
        "sha256": "13dffdd1f9c533098406fcc29204387e768b4177f75e4b896fa6d97ed4d6f2a9"
      },
      "independent-audit/trace-audit.json": {
        "bytes": 4697,
        "sha256": "1129c3ea36d05597ee57bda3ff522e1506891279cf379d840f88d0f9add07734"
      },
      "snapshot-manifest.json": {
        "bytes": 399633,
        "sha256": "0454edc2a5d44c63d15439585ace3ee06fbc24e934758db7172784002484d093"
      },
      "snapshot-integrity-after.json": {
        "bytes": 243,
        "sha256": "53c79f7c764a12845222f2969fd09201b9b5444b075baf5802cedf3c684bd775"
      }
    },
    "derivedBrowserProjection": {
      "bytes": 62513,
      "sha256": "6e4cff8a10530333314c8d0cc2ee4c530f09dbccfe93acb837e1a8062e61d5ff"
    }
  },
  {
    "label": "D",
    "run": "2026-10-07T14-06-36Z-browser",
    "sourceCommit": "6696eeef063623359fe18001b57ff8755d1be95c",
    "plannedAttempts": 3,
    "actualAttempts": 3,
    "passed": 3,
    "failed": 0,
    "modelCalls": 8,
    "modelFailures": 0,
    "phaseCounts": {
      "coaching": 2,
      "independent_reference": 3,
      "source_recognition": 3
    },
    "originalFiles": {
      "browser-report.json": {
        "bytes": 635210,
        "sha256": "ccaa63162823395e29a90c4af5c91dcf0a805eddf6f950f1c352834c8f293fd7"
      },
      "observations.json": {
        "bytes": 158718,
        "sha256": "3c454ffbf9a7e0cd94e72026a395558c3915d613420c0fa479ab252ea185f7a3"
      },
      "independent-audit/full-math-review.json": {
        "bytes": 8363,
        "sha256": "28ca4b4f4ff0c554e10690ec1dab8cadff978fb436bf40eb1433a53aca6726ca"
      },
      "independent-audit/trace-audit.json": {
        "bytes": 6938,
        "sha256": "2b4f985892fb89c15d5ff199dc801df08ebb3b4ec0499e45753ae25520a32ec2"
      },
      "snapshot-manifest.json": {
        "bytes": 399632,
        "sha256": "5cd792379c4da6dc90326a921a74c7c735d12d83ab5748c7ed06f6ddf8e6871e"
      },
      "snapshot-integrity-after.json": {
        "bytes": 243,
        "sha256": "53c79f7c764a12845222f2969fd09201b9b5444b075baf5802cedf3c684bd775"
      }
    },
    "derivedBrowserProjection": {
      "bytes": 181285,
      "sha256": "8031c929d93cd2de6c43eba5bada5f08d802435115f6083516f9c86a98a2e15e"
    }
  }
]
```

<!-- evidence:markdown-inventory bytes:695 sha256:6f854daac179cabb0fa47497bedd4de93930104d0c7fce65536f390c16d68daa -->
```json
[
  {
    "path": "source-first-production-20261007-evidence-a.md",
    "bytes": 3078619,
    "sha256": "246f1c61408d9025c65452c9ec3010503eb2044dda378f849caceec44d11c223"
  },
  {
    "path": "source-first-production-20261007-evidence-b.md",
    "bytes": 98883,
    "sha256": "48da088d323043a8ab9aec6163e2808d558852eafc84ee4232d872f1207b6342"
  },
  {
    "path": "source-first-production-20261007-evidence-c.md",
    "bytes": 102376,
    "sha256": "d245524882dd3f4bec1355d03e4b045aa4b3a23307af2ef0bc1eb5f98a479ae7"
  },
  {
    "path": "source-first-production-20261007-evidence-d.md",
    "bytes": 359133,
    "sha256": "c9d44fdc1869232f0f9ad0f1b88a80e2e1a9eb2c30c3ad74a893a92fba61c948"
  }
]
```

## 离线核验方法

每个 `<!-- evidence:... bytes:N sha256:H -->` 后的 JSON 代码块，从第一字节开始取 N 个 UTF-8 字节，即原文件或明确标注的派生 JSON；围栏前后的换行不参与其哈希。可将下列 Node 脚本保存到临时目录，从仓库根目录执行。脚本检查全部嵌入块、全部输出 SHA/字节、无图像的完整请求 SHA、PG 参考/教学正文映射以及两版 Git 源文件哈希；图像请求原 body hash 的额外依赖如上明确说明。不会调用模型、读取 env 或连接数据库。

```js
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
const root=process.cwd(), dir=path.join(root,'docs/acceptance/photo-study-latency');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function readBlocks(file){
 const text=fs.readFileSync(path.join(dir,file),'utf8'), out={};
 const pattern=/<!-- evidence:([a-z0-9-]+) bytes:(\d+) sha256:([a-f0-9]{64}) -->\n```json\n/g;
 for(const m of text.matchAll(pattern)){
  const raw=Buffer.from(text.slice(m.index+m[0].length),'utf8').subarray(0,Number(m[2]));
  assert.equal(sha(raw),m[3],`${file}:${m[1]}`);out[m[1]]=JSON.parse(raw);
 }
 return out;
}
const index=readBlocks('source-first-production-20261007-evidence.md');
let attempts=0, passed=0, calls=0, outputs=0, textRequests=0, imageRequests=0, references=0, coaches=0;
for(const label of ['a','b','c','d']){
 const blocks=readBlocks(`source-first-production-20261007-evidence-${label}.md`);
 const log=blocks.observations, report=blocks['browser-projection'];
 assert.equal(report.checks.length,blocks['run-metadata'].actualAttempts);
 attempts+=report.checks.length;passed+=report.checks.filter(r=>r.status==='passed').length;
 for(const o of log.observations){
  assert.equal(sha(o.content),o.contentSha256);assert.equal(Buffer.byteLength(o.content),o.contentBytes);outputs++;calls++;
  assert.equal(o.request.modelCode,'deepseek-flash');assert.equal(o.request.provider,'deepseek');
  const containsArtifact=JSON.stringify(o.request).includes('"artifact":');
  if(!containsArtifact){
   const request=JSON.stringify(o.request),body=JSON.stringify(o.providerRequest.body);
   assert.equal(sha(request),o.requestSha256);assert.equal(Buffer.byteLength(request),o.requestBytes);
   assert.equal(sha(body),o.providerRequest.bodySha256);assert.equal(Buffer.byteLength(body),o.providerRequest.bodyBytes);textRequests++;
  }else imageRequests++;
 }
 for(const row of report.checks){
  for(const q of row.questions||[]){
   const refs=log.observations.filter(o=>o.trace===row.trace&&o.phase==='independent_reference'&&o.candidateId===q.candidateId);
   assert.equal(refs.length,1);const o=refs[0], value=JSON.parse(o.content), task=q.storedCandidate.referenceTask;
   assert.equal(task.sourceEpoch,o.sourceEpoch);assert.equal(task.status,'ready');assert.equal(task.attempt,1);
   assert.deepEqual(task.reference,{correctAnswer:value.correctAnswer,analysis:value.analysis});
   assert.equal(q.finalCard.correctAnswer,value.correctAnswer);assert.equal(q.finalCard.analysis,value.analysis);
   const c=task.source.rawCard;
   assert.deepEqual(JSON.parse(o.request.messages[1].content),{title:c.title,type:c.type,options:c.options.map(x=>({label:x.label,content:x.content})),diagramDescription:c.diagramDescription||''});
   for(const k of ['title','type','subject','options','userAnswer'])assert.deepEqual(q.finalCard[k],q.sourceCard[k]);
   const w=q.storedCandidate.wrongQuestion;
   if(w){assert.equal(w.uploadCoachCard.analysis,value.analysis);assert.equal(w.uploadCoachCard.correctAnswer,value.correctAnswer);}
   references++;
  }
  if(row.coaching){
   const os=log.observations.filter(o=>o.trace===row.trace&&o.phase==='coaching');assert.equal(os.length,1);
   assert.equal(os[0].content,row.coaching.learningMap.content);assert.equal(row.savedReplyReloaded,true);
   assert(row.paint.samples.every(s=>s.secondFrame>s.firstFrame&&s.fontStatus==='loaded'&&s.visibility==='visible'));coaches++;
  }
 }
}
for(const item of index['image-inventory']){
 const b=fs.readFileSync(path.join(dir,item.path));assert.equal(sha(b),item.sha256);assert.equal(b.length,item.bytes);
}
let gitFiles=0;
for(const item of index['git-object-verification'].versions){
 const files=index[`snapshot-manifest-${item.runLabel.toLowerCase()}`].files;
 const input=files.map(f=>`${item.commit}:${f.path}`).join('\n')+'\n';
 const raw=execFileSync('git',['cat-file','--batch'],{cwd:root,input,maxBuffer:128*1024*1024});let offset=0;
 for(const f of files){
  const end=raw.indexOf(10,offset),header=raw.subarray(offset,end).toString();assert(!header.endsWith(' missing'),f.path);
  const size=Number(header.split(' ').at(-1));offset=end+1;
  assert.equal(sha(raw.subarray(offset,offset+size)),f.sha256,f.path);offset+=size+1;gitFiles++;
 }
}
assert.equal(attempts,28);assert.equal(passed,26);assert.equal(calls,90);assert.equal(references,32);assert.equal(coaches,24);
console.log(JSON.stringify({attempts,passed,failed:attempts-passed,calls,outputs,textRequests,imageRequests,references,coaches,images:10,gitFiles,pass:true}));

```
