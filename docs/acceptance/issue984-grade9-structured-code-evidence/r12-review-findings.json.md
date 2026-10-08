{
  "head": "41fc9a08337cc8de0067cf96132fb648132d2f82",
  "tree": "9876d061e30f189d476eac3dd4f0e1f3513f5a0c",
  "base": "4fb1e9b3e40ff60603493256b40497387f1717c5",
  "requirementsHash": "78999700c13d1352b91659b8997ff88ed56240718759a0ff3c33c935a5cbb779",
  "reviewPolicyHash": "96aa34b6ceb142466434159a70c64c1f647292dcab158f97f4b46a37538e0af0",
  "verdict": "fail",
  "findings": [
    {
      "priority": "P1",
      "message": "中文序号标题仍能冒充正文并覆盖旧完整内容。例如将1-1小节缩减为一个合法 explanation 块，text/sourceText 均为“一、反比例函数”，保留合法页码、块键及引用它的 pending 知识点，其余29节保持有效，当前门禁会接受。随后标题进入RAG，并可替换未经教师修改的旧完整正文。应补齐中文序号标题判定及导入、绑定读取、旧正文零写入回归。",
      "evidence": "静态调用链反例，未执行测试。backend/src/knowledge-admin/grade9-math-structured-manifest.ts:23-28 仅剥除阿拉伯编号及“第…章节”，保留“一、”；:43-51 因该文本不等于小节标题、点名或栏目而认作正文；:69-78、93-106 的导入、正文生成和绑定读取均接受。blockify.types.ts:102-107、blockify.service.ts:772-773 将声明的 explanation 优先分类为BODY，绕过原有中文序号标题分类。grade9-teacher-reviewable-course-sync.service.ts:128-131 接受旧生成正文作为可替换内容，:250-259 写入新标题占位。违反 Spec AC-01、AC-04 及捕获评论6059109039明确禁止小节标题充当正文的规则。"
    }
  ],
  "criteria": [
    {
      "id": "AC-01",
      "verdict": "fail",
      "evidence": "grade9-teacher-reviewable-course-sync.service.ts:28、90-136、241-259 实现固定数学原书、KB70/课程78、5目录节点/30课时和唯一绑定保护。docs/acceptance/issue984-grade9-structured-code-evidence/postgres-sync.tap.txt.md:2-4 记录真实PostgreSQL的30绑定回滚、重试及旧ready重放拒绝，同步器和数据库测试执行哈希匹配快照。r12-private-compile.json.md保存30节实际编译记录，但上述中文序号标题可覆盖旧完整正文，完整正文最低保证未满足。"
    },
    {
      "id": "AC-02",
      "verdict": "pass",
      "evidence": "grade9-teacher-reviewable-course-sync.service.ts:29、61-96 锁定英语原书哈希、KB73/课程81及20目录节点/20课时；:119-132、244-259 核验绑定并保护知识点。page-list-focused.tap.txt.md记录身份、权限、目录漂移和错误绑定回归通过；postgres-sync.tap.txt.md:5-9 记录真实PostgreSQL英语20绑定回滚、成功重试和过期重放状态不变。数据库测试使用独立observer连接。按后续确认，20节点包含导读与附录，未认定活动级细化完成。"
    },
    {
      "id": "AC-03",
      "verdict": "pass",
      "evidence": "frontend/src/views/admin/TextbookKnowledgeReview.vue:72、144 在结构及普通详情显示规定状态；同步器:255-259仅创建或更新知识点，textbook-structured-content.ts:36拒绝scoreable=true。vue-structured-cwd-fixed.tap.txt.md记录真实Vue专项通过，vue-structured.json.md覆盖五宽普通/结构详情、菜单及溢出。已读取两课程普通详情和数学结构详情的五宽截图，并与各自执行报告核对哈希。安全API夹具符合本次代码验收合同，不作为生产计数验收。"
    },
    {
      "id": "AC-04",
      "verdict": "fail",
      "evidence": "verified-textbook-import.service.ts:180-210实现结构必填、同版本保存及sourceOnly隔离；document-version-artifact-compiler.ts:172-180、263-336实现语义贡献门禁和实际映射。page-list-focused.tap.txt.md为39/39，source-pages-focused.tap.txt.md为34/34，version-public-read-focused.tap.txt.md为2/2。r12-private-compile.json.md的30节及70个chunk映射已逐项核对，记录597规范块、82候选主题、零sourceOnly泄漏和页错配，九个源码/依赖哈希匹配快照。但中文序号标题仍被接受，标题拒绝及旧完整正文防降级要求未满足。"
    }
  ],
  "limitations": [
    "阿磊，本次仅只读固定快照，分段及结构化读取完整PR、Spec、全部84条捕获评论、项目标准和固定差异；requirements.json原始字节SHA256匹配指定值。未修改文件、运行CI、启动Agent、访问快照外文件或调用业务接口。",
    "已核对历史失败和后续修复；归档通过回归未覆盖新增中文序号标题反例。当前head的最终local-ci发布证明未独立验证。",
    "私有教材原文及原图不在快照内，脱敏纯编译记录不证明全册语义正确或人工核准。",
    "本轮生产R-01～R-03仍为not_verified；其余范围及父Issue整体交付保持未完成。"
  ]
}