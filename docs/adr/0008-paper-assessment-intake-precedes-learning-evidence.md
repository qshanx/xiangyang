---
status: accepted
---

# 试卷 OCR intake 先于 LearningEvidence

学生自助上传和教师代收上传的试卷先进入 `PaperAssessmentAttempt`。它记录操作人、学习者、课时、来源、已验证的授权范围、内容哈希、确认者、OCR 候选和幂等凭据，但不是学习事实。OCR 候选只使用 `candidateRef + text`，不伪装成题库 `questionRef`；学生或授权教师明确映射并确认三道答案后，LearningUnit 先 claim 确认再交给既有微测 Handler，复用判分、错题、订正、追加式 LearningEvidence 和 Outbox 规则。

## 后果

- 未确认候选、原始试卷字节和 OCR 正文不得进入 LearningEvidence、LearnerInsight、LearningProjection 或 AI 网关。
- 学生与教师 HTTP 入口只组装同一个版本化 LearningUnit 命令；教师入口在 Multer 写盘前验证班级范围，确认时再验证，避免双端各自维护尝试或学习状态。
- Intake 的上传语义指纹只使用内容哈希而非随机 storageKey；确认以 claim/resume/finalize 和 attempt 固定下游幂等键防重。原二进制在 OCR 结束后从私有临时目录清理；确认的学习事实仍由既有微测证据幂等链裁决。
- OCR 是窄 Port，生产 Adapter 的唯一许可目标是 `http://localhost:3090/ocr`，且仅在 `OCR_SERVICE_URL` 与其精确相等时启用。请求禁止重定向，不发送原文件名，不记录正文；目录逃逸、符号链接、超过 10MB 的输入、超限响应、未配置或其他目标均失败关闭。OCR 不接业务数据库，也不拥有学习状态。
