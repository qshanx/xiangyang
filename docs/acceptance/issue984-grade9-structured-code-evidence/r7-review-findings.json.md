{
  "head": "18a065d2bdbb3afc56e013d96142a253c404bfd0",
  "tree": "095a46c11112f41b1ae7e25d2d03a1b3d0341301",
  "base": "4fb1e9b3e40ff60603493256b40497387f1717c5",
  "requirementsHash": "1aa63bdcb11c95137f4da5c7908a812003563ad064fed046fb027986630c4c29",
  "reviewPolicyHash": "96aa34b6ceb142466434159a70c64c1f647292dcab158f97f4b46a37538e0af0",
  "verdict": "fail",
  "findings": [
    {
      "priority": "P1",
      "message": "仅有格式化小节标题的结构清单仍可通过，并覆盖旧完整正文。例如第一节只保留 text/sourceText 为“1-1 反比例函数”的 explanation 块，合法页码、块键和 pending 知识点均保留，其余小节不变：该文本不等于 title“反比例函数”，因此被接受。后续将它视为正文、生成 chunk，同步器也只检查 sourceBody 非空，允许替换未被教师修改或复核的旧完整正文。这违反 AC-04 的标题占位拒绝及防降级要求，也破坏 AC-01 的完整正文保证。应识别带编号、Markdown 标记的标题占位，并补充相应拒绝及旧正文保护回归。",
      "evidence": "backend/src/knowledge-admin/grade9-math-structured-manifest.ts:27-37 仅按标题字符串不等及声明角色判断正文，:53-59 将块直接拼为 sourceBody；backend/src/blockify/blockify.types.ts:102-107 将 explanation 强制分类为 BODY，backend/src/blockify/blockify.service.ts:312-345 保留短块贡献；backend/src/knowledge-admin/grade9-teacher-reviewable-course-sync.service.ts:128-131 允许替换原版本生成正文，:249-259 仅检查新正文非空后更新。backend/test/grade9-math-structured-manifest.spec.ts:27-29 仅覆盖完全相等的标题。此为静态调用链反例，未运行新测试。"
    }
  ],
  "criteria": [
    {
      "id": "AC-01",
      "verdict": "fail",
      "evidence": "固定数学身份、5单元/30课时和绑定保护见 backend/src/knowledge-admin/grade9-teacher-reviewable-course-sync.service.ts:27-28、90-136、241-259。docs/acceptance/issue984-grade9-structured-code-evidence/postgres-sync.tap.txt.md 记录真实 PostgreSQL 独立连接验证30绑定、失败回滚、重试晋升和旧版本重放拒绝；r7-private-compile.json.md 记录实际30节正文编译。但上述标题占位反例仍可写入知识点，完整正文最低保证不成立。"
    },
    {
      "id": "AC-02",
      "verdict": "pass",
      "evidence": "英语固定 PDF、KB73、课程81及20/20目录限制见 backend/src/knowledge-admin/grade9-teacher-reviewable-course-sync.service.ts:29、90-136；同服务事务同步及唯一活跃绑定核验覆盖版本替换与受保护知识点。docs/acceptance/issue984-grade9-structured-code-evidence/semantic-roles-focused.tap.txt.md 记录70/70定向回归；postgres-sync.tap.txt.md 记录真实 PostgreSQL 英语20绑定的回滚、重试晋升和过期重放拒绝。"
    },
    {
      "id": "AC-03",
      "verdict": "pass",
      "evidence": "普通及结构详情提示分别见 frontend/src/views/admin/TextbookKnowledgeReview.vue:144、72；同步写入仅为待复核知识点，见 backend/src/knowledge-admin/grade9-teacher-reviewable-course-sync.service.ts:249-259；结构候选要求 scoreable=false，见 backend/src/courses-admin/textbook-structured-content.ts:36。docs/acceptance/issue984-grade9-structured-code-evidence/vue-structured-cwd-fixed.tap.txt.md 记录真实 Vue 浏览器1/1通过，vue-structured.json.md 覆盖320/390/430/1024/1440px普通与结构视图、菜单和溢出；五张结构截图已核对。该合同明确允许安全 API 固定数据。"
    },
    {
      "id": "AC-04",
      "verdict": "fail",
      "evidence": "结构必填、同版本存储和 OCR sourceOnly 隔离见 backend/src/knowledge-admin/verified-textbook-import.service.ts:180-210；实际贡献块门禁见 backend/src/knowledge-admin/document-version-artifact-compiler.ts:172-180。docs/acceptance/issue984-grade9-structured-code-evidence/r7-private-compile.json.md 记录冻结实际教材30节、597正文块全部进入70 chunks、零sourceOnly泄漏、零来源页错配和零可评分题；已逐节及逐chunk核对，并核对所列执行源码哈希。但标题占位拒绝及旧完整正文防降级仍存在上述阻断缺陷，现有70/70回归未覆盖格式化标题反例。"
    }
  ],
  "limitations": [
    "阿磊，本审查仅使用固定快照；已完整读取捕获需求、全部75条Issue评论、项目标准及固定差异，长JSON按结构逐项核对；requirements.json原始字节SHA256匹配指定值。未修改文件、运行CI或访问快照外材料。",
    "核对了历史失败及后续修复证据；既有执行记录按相关源码一致性判断，不能视为当前head的完整CI成功证明。",
    "私有教材原文和图片未包含于快照，实际教材纯编译结论依据捕获执行记录；生产上传、真实后端页面和实际AI引用的R-01～R-03仍为not_verified，其他验收项及父Issue整体交付不在本次通过范围。"
  ]
}