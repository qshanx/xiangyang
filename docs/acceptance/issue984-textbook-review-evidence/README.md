# #984 七上数学教材候选复核：当前脱敏验收证据

关联 #984。当前证据绑定本轮验收工作区和运行时实现版本，来自隔离教师复核路径、私有导入与同回执恢复演练。材料不含教材正文、OCR 原文、原书页、候选具体内容、运行环境地址或鉴权信息。

## 当前结论的唯一证据入口

- [覆盖读回](readback-coverage.redacted.json)：四个候选的状态、权限、固定整包 SHA 合同与运行时 aggregate `orderAndRelationDigest`。两项承诺共同约束四段的来源包和运行时内容/题目顺序；还记录正式/RAG 19 项、私有 sidecar、4 组共 83 项受保护写侧的前后 `{rowCount,rowSetDigest}`，每一项前后相同。这些承诺不替代人工对教材正文的核对。
- [当前视觉清单](visual-capture-manifest.redacted.json)：12 张真实浏览器像素遮蔽派生图，位于 [`visuals/final-3dfec66e-pixel-mask/`](visuals/final-3dfec66e-pixel-mask/)。320、390、430、1024、1440 五种宽度都各有节点切换和刷新；1024 和 1440 都完成 OCR 展开并保留原书对照同屏。两种宽度均记录规范正文/OCR 至少 385px、原书栏至少 200px 的可读性下限。派生图保留真实浏览器未遮蔽像素，不含教材内容或原始截图。
- [四段回顾恢复账本](recovery-steps.redacted.json)：共同标记、四个 sidecar、回执、备份、恢复状态和两项素材在每一步的脱敏状态。它验证任意一个 sidecar 缺失时整组隐藏，半资产恢复拒绝，同回执补齐后才清理，重试不写入。
- [三角形回执恢复账本](triangle-recovery-steps.redacted.json)：覆盖“回执已写、恢复记录尚未建立”及“回执删除失败”两个中断窗口；两者都保留回执、备份和素材，补齐同回执条件后才清理，重试为零写入。
- [顶层清单](screenshot-manifest.redacted.json)：绑定以上派生材料、实现版本和 VC 覆盖范围；它是本轮最终结论的唯一清单入口。

## 本轮可复核结论

| 验收面 | 当前脱敏证据所证明的范围 |
|---|---|
| 四段回顾候选 | `1-6`、`2-5`、`3-4`、`5-4` 依固定整包合同和运行时 aggregate `orderAndRelationDigest` 绑定顺序；对应物理页为 46、75、97、158，内容块/题目计数分别为 7/7、5/5、5/5、5/5。 |
| 人工复核边界 | 全部保持 `pending_human_review` 且不可评分；没有进入正式知识点、题库、知识库、RAG、AI 教练或学生侧。 |
| 读取与写入权限 | 教师须同时具有 `course:view`、`knowledge_base:view` 及对应教材知识库授权，才可只读核对候选和原书；无授权教师及普通管理员均拒绝。旧知识点审批写入仍限超级管理员或具有 `course:edit` 的授权管理员。 |
| 受保护写侧 | 正式/RAG 19 项、私有 sidecar、4 组共 83 项受保护写侧均有独立前后 `{rowCount,rowSetDigest}` 读回，结果相同。 |
| 失败关闭与续跑 | 四段任意一个 sidecar 不完整时整组不可见；错误来源或绑定不创建候选；恢复前任一资产缺失都拒绝清理。 |
| 浏览器复核 | 五种宽度均完成节点切换与刷新，无横向溢出；1024 和 1440 均完成 OCR 展开且原书对照同屏，规范正文/OCR ≥385px、原书栏 ≥200px。12 张图是对真实浏览器截图作像素遮蔽后的派生物。 |

## 旧材料的定位

`visuals/final-3dfec66e/` 内十张以浏览器状态**重新绘制**的 canvas 图，以及以下文件，均是历史材料，只用于审查早期的脱敏方法与布局几何，**不得**作为 VC-01 至 VC-04 或当前浏览器结果的依据：

- [历史 readback](readback.redacted.json)
- [历史恢复 readback](recovery-readback.redacted.json)
- `visuals/review-candidate-320.png`
- `visuals/review-candidate-430.png`
- `visuals/review-candidate-1024.png`
- `visuals/review-structure-1440.png`

原始报告和原始浏览器截图不进入 Git。获授权复核人仅可按既定私有验收流程查看原始材料；未获授权的读者只能检查本目录的非可逆派生材料和单向摘要。

## 重跑边界

1. 通过项目规定的隔离验收入口重采集教师复核路径的只读浏览器记录和前后快照。
2. 在独立私有环境执行导入、失败关闭、回执恢复和重试；不连接生产数据库。
3. 对照 [顶层清单](screenshot-manifest.redacted.json) 的派生文件、实现版本和 VC 覆盖范围。

本证据包不证明 OCR 正确率、知识点教学质量、教材完整性、人工审核通过、学生可见性或生产环境状态。人工确认前，候选必须持续保持 `pending_human_review`。
