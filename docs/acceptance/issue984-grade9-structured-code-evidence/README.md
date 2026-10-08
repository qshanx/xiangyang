# #984 九上数学结构正文代码验收证据

这是代码交付证据，不是生产上传或实际AI教练验收。原PDF、教材正文、图片及私有内容包不进Git。

- `complete-private-compile.json.md`：最终落盘内容包的真实readCandidate→Blockify→Compiler逐节证据和70个actual contributor映射。30节、57,290字、597正文块、589 RAG块、82候选知识点主题、499原题/例题/活动候选、32原书解答、156图像；157页原书sourceOnly均未进入RAG。全册待人工复核，部分图形为整页对照；不生成原书缺失答案或可评分题。
- `private-compile-redacted.json.md`：历史137块结构候选，后续逐节正文验收发现摘要不足，已停用并补全，禁止上传或作为全文通过证据。
- `targeted.tap.txt.md`：48/48，含数学结构必填、占位降级拒绝、JSONB canonical哈希及真实切片贡献块反例。
- `postgres-sync.tap.txt.md`：真实隔离PostgreSQL1/1；独立连接读取数学30/英语20绑定，失败回滚、续跑晋升、旧ready重放拒绝。最终同步源码在r3部分CI亦通过；新证明仍须最后完整部分门禁通过。
- `vue-structured-cwd-fixed.tap.txt.md`、`vue-structured.json.md`：真实Vue与合成API数据，在320/390/430/1024/1440px检查结构正文可调用状态、手机菜单及溢出。截图保留私有执行目录，JSON记录哈希，不是生产截图。错误cwd造成404的初始失败保存于`vue-structured.tap.txt.md`。
- `ci-r3-failure.md`、`photo-path-diagnosis.json.md`：r3部分CI被既有测试的中文URL路径错误阻断，保留真实失败与单例只读诊断；`photo-path-focused.tap.txt.md`为修正路径后实际10/10通过，不删除或跳过失败用例。首次单组件监听被sandbox阻断保留于`photo-path-sandbox-failure.txt.md`。
- `execution-identity.json.md`：执行入口、源码及产物哈希、各版本时间边界。

生产正文、同版PDF与实际AI引用须在部署和上传后另外验收，尚未通过。不能把可读内容包、CI或ready回执称为生产已可用。
