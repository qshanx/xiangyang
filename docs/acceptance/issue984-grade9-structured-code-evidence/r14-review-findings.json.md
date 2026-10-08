```json
{
  "head": "1ff2b559f32d933bfa00159c0b7e33318d1603ee",
  "tree": "3a2e51f416e7eabc3087ed331086c48be133c49d",
  "base": "4fb1e9b3e40ff60603493256b40497387f1717c5",
  "requirementsHash": "330d1c75fb7c67a17b099a58d45b81fe47b486f03e68e18db4b9098932f32b33",
  "reviewPolicyHash": "96aa34b6ceb142466434159a70c64c1f647292dcab158f97f4b46a37538e0af0",
  "verdict": "fail",
  "findings": [
    {
      "priority": "P1",
      "message": "来源判定仍会拒绝带来源标签的真实短公式。例如合法 explanation 块以“来源：PDF 第10页，x≠0。”作为某知识点的唯一支撑时，会被判为纯页码说明，导致整份清单导入失败；版本正文生成和教师结构读取也会拒绝。应按完整页码项识别来源，避免把数学变量和运算符全局剥除，并补充此类公式的三条路径回归。",
      "evidence": "backend/src/knowledge-admin/grade9-math-structured-manifest.ts:36-43：忽略大小写的字符类 IVX 会删除变量 x，\\p{S} 删除 ≠，数字和标点也被删除，使上述真实公式的 pageOnly 为空。只读字符串表达式核对确认该分支返回 true；“PDF 第10页：x=1。”同样误判。:49-58 因而认定没有正文，:78-85 拒绝导入，:100-113 拒绝版本正文及绑定读取。违反 AC-01/AC-04 的有效正文合同，以及捕获评论6065147915、6065187554明确保留带来源信息真实定义/公式的边界。"
    }
  ],
  "criteria": [
    {
      "id": "AC-01",
      "verdict": "fail",
      "evidence": "grade9-teacher-reviewable-course-sync.service.ts:28、90-136、139-205、241-260实现固定数学原书、KB70/课程78、5目录节点/30课时、唯一绑定与教师保护。docs/acceptance/issue984-grade9-structured-code-evidence/postgres-sync.tap.txt.md:2-4记录真实PostgreSQL的30绑定回滚、重试及旧ready重放拒绝，同步器和数据库测试执行哈希匹配快照。但上述带来源短公式会被拒绝，不能满足有效结构正文导入和读取保证。"
    },
    {
      "id": "AC-02",
      "verdict": "pass",
      "evidence": "grade9-teacher-reviewable-course-sync.service.ts:29、61-136、139-260锁定英语原书哈希、KB73/课程81，核验目录、身份、受保护知识点及20个唯一绑定。source-teaching-focused.tap.txt.md记录固定profile、课程编辑权限、目录漂移与错误绑定回归通过；postgres-sync.tap.txt.md:5-7记录真实数据库20绑定失败回滚、成功重试和过期重放状态不变。按后续确认，20目录节点包含导读和附录，不代表20个教学单元或活动级细化完成。"
    },
    {
      "id": "AC-03",
      "verdict": "pass",
      "evidence": "frontend/src/views/admin/TextbookKnowledgeReview.vue:72、144保留规定状态提示；同步器仅创建或更新知识点，textbook-structured-content.ts:36拒绝scoreable=true。vue-structured-cwd-fixed.tap.txt.md记录真实Vue专项1/1通过，vue-structured.json.md覆盖五宽普通及结构详情、菜单和溢出检查。已读取两课程普通详情、导入入口及数学结构详情的320/390/430/1024/1440截图，并核对各自执行报告哈希。安全API夹具符合本次代码验证合同，不作为生产验收。"
    },
    {
      "id": "AC-04",
      "verdict": "fail",
      "evidence": "verified-textbook-import.service.ts:181-210实现30节结构必填、同版本保存及sourceOnly隔离；document-version-artifact-compiler.ts:172-180、263-336实现语义支撑贡献门禁和实际映射。source-teaching-focused.tap.txt.md为39/39，来源链路34/34、版本公开读取2/2均有实际输出。r14-private-compile.json.md全部30节及70个chunk映射已核对，597规范块、82候选主题、零sourceOnly泄漏，9个源码/依赖哈希匹配快照。但现有回归未覆盖来源标签加x≠0等短公式，三个正文入口仍错误拒绝有效内容，见P1。"
    }
  ],
  "limitations": [
    "阿磊，本次仅只读固定快照；完整读取PR、Spec、89条捕获Issue评论、项目标准及固定差异，长记录按结构逐项核对。requirements.json原始UTF-8字节SHA256匹配指定值。未修改文件、运行CI、启动Agent、访问快照外文件或调用业务接口。",
    "已核对历史失败及修复记录；本次反例依据静态调用链和只读字符串表达式核对，未运行业务测试。当前head的最终local-ci发布证明未独立验证。",
    "私有教材原文和图片不在快照内，脱敏编译记录不能证明全册语义正确或人工核准。",
    "生产R-01～R-03保持not_verified；本次范围之外的验收及父Issue整体交付仍未完成，历史生产导入不能验收本次正文升级。"
  ]
}
```
