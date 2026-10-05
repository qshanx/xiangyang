# Pi 报告服务本地实施记录

关联 #936。隔离分支 `codex/pi-report-service`，报告基础 `3ba3c17a956c1dd81e4aae6a9bf5fd062bac6d72`，合并点 `48ebdf74e395ae2f9acd2b1aa1b851cd0934e643`。以下为实现工作区验收记录；正式提交及 CI 证明另行登记。

## 已完成与证据

- PASS：后台保存消息快照、冻结规范正文、原图与导出图哈希及私有图片副本。真实 PostgreSQL 回归验证失败重试复用正文及图片、旧 attempt 拒绝、未发布候选不可读。修改原始图片后重试仍读取冻结副本。
- PASS：Pi 两阶段 SDK 工具循环；正文经来源覆盖及独立题答检查，排版仅允许受控参数。下载后容器外独立 OOXML 校验正文、数学、图片及关系，拒绝篡改产物。
- PASS：SQLite WAL 幂等、调用方隔离、串行执行、代次保护；运行配置纳入请求哈希。启动先杀旧任务；仅清理超过24小时且失败或已确认取走的终态任务，未取产物保留。
- PASS：正式入口 `PI_REPORT_ONLY=1 bash scripts/local-staging.sh start|status|stop` 已实跑。任务容器 network=none；专用 Unix socket 代理持有公共模型凭据，固定上游和模型。API 桥接仅发布 localhost3020，不挂 Docker socket。launcher 持有 Docker socket且仅接受 UUID。
- PASS：隔离探针验证公网、宿主数据库不可达，无上游凭据/Docker socket/其他任务目录。stop 实测清空本部署标记的动态任务；代理另设185秒寿命。此为本机 Docker 验证，未代替服务器 Linux 验收。
- PASS：后端生成器及 Pi 客户端13/13；Word与篡改校验11/11；Pi服务10/10；规划器19/19；后端 TypeScript 编译通过。
- PASS：真实 PostgreSQL候选与业务E2E组合2/2；补充冻结图片后E2E1/1。涵盖32条消息、StudentService、版本、租约、Word及家长/陌生人/撤权HTTP访问。模型与HTTP身份使用测试替身，不能称为真实登录浏览器验收。
- 双轴静态评审发现图片副本、CI日志路径和配置重载问题，均修复并复核；自动审批对学习材料出站的疑问已经阿磊明确授权解决。

## 真实公共 DeepSeek 实测（保留首次失败）

使用既有模型ID17，`deepseek-flash`，`https://api.deepseek.com`。密钥仅在本地私有配置及专用代理；未输出、未提交。使用明确合成的4条数学学习对话，不冒充真实学生。

1. 固定合成报告排版任务 `771df286-f0d8-4b12-b95c-bcce3ff021e6` 成功，2次工具调用，DOCX10441字节，容器外独立校验通过。
2. 真实正文生成任务 `e4a46517-efb4-4bbc-a705-840d9ff9323f` 成功，并经过后端独立题答模型检查。首次排版 `fd4b0999-1ee8-425b-9f74-f3feb6cf621c` 失败，旧版本仅保存execution_failed，不能断言具体根因。
3. 补齐布局参数schema、合法块引用及默认宽度边界后，复用相同冻结正文重试成功：后台任务 `0f77ff60-f325-4f6c-b47d-8c319452d95f`，DOCX11638字节。正文SHA256 `ca0bb8d6211b7859b923bbddef3074d94ad98c4dd4c0b8876c1d01c66e2c026a`。
4. 逐页检查发现短章节分页过多，调整排版指令后，仅重排相同正文成功：后台任务 `8195deb4-51e6-402a-8d8a-7bb69e63fe1b`，DOCX11625字节，SHA256 `9ed6a48a7d3510ad81ed7363d21fef76403256c30039e17c4243681b531f92cc`。客户端独立校验通过并确认取走。

上述是不同阶段的有限样本，包含一次失败，不据此声称生成成功率100%。私有输出保存在忽略目录 `.local-staging/pi-report/`。

## 限制和交付边界

未生产部署、未合并、未关闭Issue。尚需固定提交正式CI及推送PR；完整登录浏览器→真实学生→家长下载路径及服务器专项验收未执行。`artifactManifest`字段仍为预留，当前验证依据规范正文、图片清单、私有DOCX哈希和执行结果。原始消息仍按权限/指纹重验，发生变化时失败关闭，不能声称能脱离来源生成。

部署与本地配置见 `pi-report-local-runbook.md`。本记录不能充当生产发布或Issue关闭证明。

最终 Word 经 LibreOffice 转为3页PDF并逐页渲染目视检查：中文、分数公式、表格可读，无明显裁切，参考答案另起页。第2页练习后留有书写空间。本地字体配置已修正；此项为转换及视觉检查，未执行物理打印。

## 生产发布接线与OfficeCLI（待正式发布）

新增生产Docker发布/恢复入口，仅由国内正式入口调用；已有公共DeepSeek在服务器本地转换为专用代理配置，不复制生产.env到模型容器。升级清理失败和备份失败后恢复旧服务的回归2/2。OfficeCLI1.0.152固定官方二进制哈希；首次实际Word读取发现libssl缺失，补齐后版本和离线Word读取均通过。针对宿主root写入0600产物，验证容器以无capabilities的root只读挂载单个合成文档。

新增发布验收脚本在本地Docker实际执行：合成材料→公共DeepSeek正文→排版→容器外Word独立校验全部通过，产物位于忽略目录release-acceptance.docx/json。服务器尚未执行，正式SHA及run待Issue登记。
