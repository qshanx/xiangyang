# 错题本、出错频率与多人题库建设

阿磊，本轮沿用同会话核验的 cc43f4d0d3817b15286aa152a574ab0df47a2327 固定源码。仅做静态读取，没有重新查询生产、实测并发或修改业务代码。其他任务中的未发布修改不计入本报告。

结论：学生与题目的基础关系合理，但当前计数字段不能直接当作错误率；拍照上传题目的统一身份、完整作答统计和公共题库审核需要收敛。

## 当前关系

| 层 | 当前载体 | 作用与限制 |
|---|---|---|
| 题库题目 | QuestionBank、Question、QuestionOption | 保存题干、答案、解析、难度、来源、审核/内容版本与哈希 |
| 学生错题条目 | WrongQuestion | 有 userId+questionId 唯一约束；同题可对应多个学生各自的条目，同学生同题只有一个汇总条目 |
| 再次订正 | WrongQuestionReview | 保存订正对错与时间；不是所有练习入口的完整作答表 |
| 生命周期 | errorOccurrenceCount、correctionStatus、LifecycleReceipt | 新路径区分累计错误与待订正状态，并用版本与幂等凭证控制写入 |
| 作答事实 | LearningEvidence、StudyRecord、固定选题/判分快照 | 微测 Evidence 有逐题正确性，StudyRecord 主要保存该轮汇总；其他入口的明细完整性须逐一验收 |
| 题目知识点 | knowledgePointId、QuestionKnowledgePoint | 有主字段与多知识点关联；需要明确主考点和辅助考点，不能一次答错就认定所有关联点都不会 |

100 个学生做同一题库题目，应复用同一个题目身份，分别保存每个人的每次作答；只有发生错误的学生产生或更新自己的错题条目。身份来自登录后的服务端 userId；所有学生端读写仍需校验本人，班级统计需教师范围授权。仅有唯一约束不等于已验证所有接口授权。

## 已确认的统计口径问题

1. 旧 `wrongCount` 在正确订正时减 1，在错误时加 1；上传变式训练全对时会置 0。所以它不是历史累计错误次数，更不是错误率。
2. 新 `errorOccurrenceCount` 独立保存错误累计，正确订正不扣减；历史未迁移行可能为空，不能默认置零。修复历史口径应从可信作答/复习记录恢复，无法恢复时标记历史不完整。
3. 旧订正路径在正确作答时也更新 `lastWrongAt`。按时间窗统计错误应使用真实错误事件时间，不能把这个字段直接当作最近错误发生时间。
4. 微测有逐题对错事实，但本轮检查的上传变式路径将结果保存到 TrainingSet 并直接更新错题状态；该方法未写 LearningEvidence。不能认为当前所有入口的“对、错、重试”已在一个统计口径里完整汇合。

来源：[错题表](https://github.com/Seekers2001/xiangyang/blob/cc43f4d0d3817b15286aa152a574ab0df47a2327/backend/prisma/schema.prisma#L3859)、[旧订正计数与时间](https://github.com/Seekers2001/xiangyang/blob/cc43f4d0d3817b15286aa152a574ab0df47a2327/backend/src/learning-core/adapters/prisma/prisma-correction-attempt-processor.ts#L80)、[新生命周期写入](https://github.com/Seekers2001/xiangyang/blob/cc43f4d0d3817b15286aa152a574ab0df47a2327/backend/src/learning-core/correction/adapters/prisma-wrong-question-lifecycle-processor.ts#L27)、[上传训练提交](https://github.com/Seekers2001/xiangyang/blob/cc43f4d0d3817b15286aa152a574ab0df47a2327/backend/src/student/student-uploaded-wrong-question.service.ts#L65)。

## 应分别计算的指标

| 指标 | 建议口径 |
|---|---|
| 学生同题错误次数 | 某时间窗内，该学生对该题版本的有效错误作答次数，排除请求重试 |
| 学生同题错误率 | 同一范围错误次数 / 有效作答次数；正确作答也必须记录，未作答不算错 |
| 题目首答错误率 | 指定学生群体中，首次有效作答错误人数 / 首次有效作答人数；与反复订正次数分开 |
| 知识点错误率 | 固定知识点映射与题目版本后汇总有效作答，明确主/辅助知识点及多点计数规则 |
| 订正后再错率 | 满足指定复测窗口的学生中，再次独立作答错误的比例；没有复测不能记为成功 |

例如 100 人首次作答、30 人错误，首答错误率是 30%；这 30 人反复订正产生的额外错误次数不应改变首次作答的分母。所有指标同时展示人数/次数、时间范围、首次或重复、是否使用提示及样本覆盖。上传一张自述错题只能记录一次上报，不能倒推出此前做过几次、错过几次。

## 同一道题与相似题怎么识别

已在题库中选出的题目使用统一 questionId 与版本。当前拍照上传确认调用 `question.create`，没有按题目指纹先复用已有记录；不同上传草稿即使题面相同，也可能产生不同题目 ID。`userId+questionId` 去重无法合并这些内容相同但 ID 不同的题。

建议保留原始上传来源与学生作答，把整理后的公共题面独立管理。完全一致的题可经规范化指纹发现候选；OCR 变化、选项重排、公式/图形变化需要题目对照和审核。相似检索只用于找候选，不能直接合并；“换数字的同类题”属于题目家族/同知识点，仍是不同题目。合并时保留别名映射和历史版本，不能重写旧学生事实。

现有 contentHash 同时包含答案、难度等内容，而且上传与正式审核路径的计算字段不一致，不适合不加区分地充当统一题目身份。应区分题目身份匹配、不可变内容版本哈希和提交幂等键。

## 公共题库建设需要先统一入口

上传确认后，当前代码把原题和五道变式写入“学生上传公共题库”，直接设置 approved、published_ready 与 status=1；这里的学生确认不能等同于独立的教师质量审核。它们采用上传专用 questionHash，正式 QuestionSupply 又会校验 canonicalReviewedQuestionContentHash，故同一个 approved 字段不能证明所有选题路径都认为题目可用。本轮没有证明这些题已被分发给其他学生。

建议流程：来源收集 → OCR/题面校对 → 重复候选核对 → 学科年级/知识点标注 → 答案解析审核 → 固定内容版本 → 发布 → 根据作答与反馈复审。学生上传先作为个人资料或待审核候选；是否进入公共题库另走受控审核。AI 生成变式也需质量门槛。

复用现有 Question、审核事件、选题快照与知识点关联，统一写入规则、哈希和可用状态。按目标课时建立知识点、题型、难度、已审核有效题量的覆盖矩阵；此前生产数量只是某时点快照，不能替代本次正式题库盘点。

来源：[上传确认](https://github.com/Seekers2001/xiangyang/blob/cc43f4d0d3817b15286aa152a574ab0df47a2327/backend/src/student/student-uploaded-wrong-question.service.ts#L26)、[公共库与已审核标记](https://github.com/Seekers2001/xiangyang/blob/cc43f4d0d3817b15286aa152a574ab0df47a2327/backend/src/student/student-uploaded-wrong-question.service.ts#L124)、[正式可用性校验](https://github.com/Seekers2001/xiangyang/blob/cc43f4d0d3817b15286aa152a574ab0df47a2327/backend/src/learning-core/content/adapters/prisma-question-supply.ts#L514)、[正式内容哈希](https://github.com/Seekers2001/xiangyang/blob/cc43f4d0d3817b15286aa152a574ab0df47a2327/backend/src/learning-core/content/implementation/reviewed-question-content.ts#L34)。

## 最小改进与验收

先统一每个入口的作答事实契约，再从现有权威事实构建逐题作答查询投影。建议字段为 learnerRef、questionRef+revision、attemptRef、场景（初答/订正/变式/复测）、结果、发生时间、来源事实引用和评分版本；题目/知识点映射按当时版本固定。已有快照与 Evidence 可复用，避免建立第二套手工维护的真相。

错题本保持每学生每题的当前状态与累计展示；频率从去重后的逐次作答计算，班级汇总从同一批受授权事实派生。请求幂等按具体作答轮次控制，不能用“学生+题目”把真实的第二次作答去掉。

验收至少覆盖：两个学生同题分别错 1 次和 3 次；同学生错→对→错；网络重复提交；同题重复上传；同类题不被误合并；正确答案修订前后的历史统计；100 人首答与反复订正分别统计；上传记录不具备总尝试次数时返回数据不足；学生只能看本人、教师只看授权班级。

当前关系能够表达几十/几百学生独立作答，不代表已经通过该人数的并发容量测试。本轮结论是设计与源码审查，后续需以合成多人端到端测试验证统计和授权。
