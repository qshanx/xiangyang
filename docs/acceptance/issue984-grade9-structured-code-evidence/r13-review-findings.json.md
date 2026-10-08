```json
{
  "head": "5dd2be5f00af70aa2edde5f45e20627f6974f0d3",
  "tree": "0802dd9b098dfffcad2c9e5408dc38758ba64153",
  "base": "4fb1e9b3e40ff60603493256b40497387f1717c5",
  "requirementsHash": "adc5d7aa3fa16f25065cce1b810c2dd5a96765c2533fd03744348005139358eb",
  "reviewPolicyHash": "96aa34b6ceb142466434159a70c64c1f647292dcab158f97f4b46a37538e0af0",
  "verdict": "fail",
  "findings": [
    {
      "priority": "P1",
      "message": "来源说明门禁会错误排除带来源信息的真实数学正文。例如合法 explanation 块的唯一支撑句为“来源：PDF 第9页，三角形内角和为180°。”，当前检查仍将整句判为纯来源说明，导致完整清单导入被拒绝；同一检查也用于版本正文及教师结构读取。应仅排除没有数学正文的来源说明，并补充带字段标签、冒号和真实讲解的回归。",
      "evidence": "backend/src/knowledge-admin/grade9-math-structured-manifest.ts:34–41 的第二个正则只检查来源字段前缀，没有检查其后是否包含正文；:50–52 因此排除整行，:74–81 拒绝导入，:96–109 同样拒绝正文生成和绑定读取。只读提取该函数核对，上述句子及“原书页码：第9页。一般地，形如 y=k/x（k≠0）的函数叫做反比例函数。”均返回 true。backend/test/grade9-math-structured-manifest.spec.ts 的有效反例仅覆盖无字段冒号的“PDF 第9页中……”形式。此误判违背 AC-01/AC-04 的有效正文读取合同及材料中明确保留带来源信息真实讲解的边界。"
    }
  ],
  "criteria": [
    {
      "id": "AC-01",
      "verdict": "fail",
      "evidence": "backend/src/knowledge-admin/grade9-teacher-reviewable-course-sync.service.ts:28、90–136、241–259 实现固定数学原书、KB70/课程78、5目录节点/30课时、唯一绑定和教师保护。docs/acceptance/issue984-grade9-structured-code-evidence/postgres-sync.tap.txt.md:2–4 记录真实 PostgreSQL 的30绑定回滚、重试和旧ready重放拒绝，同步器及数据库测试执行哈希匹配快照。r13-private-compile.json.md 保存30节实际编译记录，五宽结构截图可读；但上述有效数学正文会被共享门禁错误拒绝，正文导入及读取保证存在缺口。"
    },
    {
      "id": "AC-02",
      "verdict": "pass",
      "evidence": "backend/src/knowledge-admin/grade9-teacher-reviewable-course-sync.service.ts:29、61–96、119–132、241–259 锁定英语原书哈希、KB73/课程81及20目录节点/20课时，核验身份、目录、受保护知识点和唯一绑定。chinese-title-focused.tap.txt.md 保留身份、权限、目录漂移和错误绑定回归通过记录；postgres-sync.tap.txt.md:5–9 记录真实 PostgreSQL 英语20绑定回滚、成功重试及过期重放状态不变，测试通过独立连接观察。20节点按后续决定包含导读与附录，不代表活动级细化完成。"
    },
    {
      "id": "AC-03",
      "verdict": "pass",
      "evidence": "frontend/src/views/admin/TextbookKnowledgeReview.vue:72、144 在结构及普通详情显示规定状态；同步器:255–259 仅创建或更新知识点，backend/src/courses-admin/textbook-structured-content.ts:36 强制候选题 scoreable=false。vue-structured-cwd-fixed.tap.txt.md 记录真实 Vue 专项1/1通过，vue-structured.json.md 覆盖五宽普通/结构详情、菜单与溢出。已读取两课程普通详情及数学结构详情的320/390/430/1024/1440截图，并核对各自执行报告哈希；安全API夹具符合本次代码验收合同。"
    },
    {
      "id": "AC-04",
      "verdict": "fail",
      "evidence": "backend/src/knowledge-admin/verified-textbook-import.service.ts:180–210 实现结构必填、同版本保存和sourceOnly隔离；document-version-artifact-compiler.ts:172–180、263–336 实现语义贡献门禁及实际映射。chinese-title-focused.tap.txt.md 为39/39，source-pages-focused.tap.txt.md 为34/34，version-public-read-focused.tap.txt.md 为2/2。r13-private-compile.json.md 的30节及70个chunk贡献记录已结构化核对，记录597规范块、82候选主题、零sourceOnly泄漏和页错配，九个源码/依赖哈希匹配快照。但来源字段前缀仍导致真实语义支撑被错误排除，见P1。"
    }
  ],
  "limitations": [
    "阿磊，已分段读取完整PR、Spec、全部87条捕获Issue评论、项目标准及固定差异；requirements.json原始UTF-8字节SHA256匹配指定值。未修改文件、运行CI、启动Agent、读取快照外材料或调用业务接口。",
    "历史失败及修复证据已核对；本次新增反例通过源码分析和只读纯函数核对确认，未执行完整导入。当前head的最终local-ci发布证明未独立验证。",
    "私有教材原文和原图不在快照内；脱敏编译记录不证明全册语义正确或人工核准。",
    "生产上传、真实教师页/同版PDF及实际AI引用的R-01～R-03仍为not_verified；其他范围及父Issue整体交付保持未完成。"
  ]
}
```
