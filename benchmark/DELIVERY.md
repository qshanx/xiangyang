# 编码到上线验收流程

本流程用于“教材已入 RAG，但课程或内容没有在学生页面显示”等功能交付。它不会自动授权部署，也不取代教材质量 Benchmark。

## 三层职责

- Agent 阅读 AGENTS.md，理解需求、修改代码、分析失败。
- contracts/delivery.example.json 规定环境、版本、教材、身份、入口和预期行为。编码前填写并冻结。代码版本确定后建立最终版本合同，保留初始合同。
- scripts/check-delivery.mjs 核验结果、证据文件、哈希和部署后时间，计算交付状态。既有测试脚本或浏览器工具负责执行实际检查。

## 运行方法

1. 将合同复制到本机 benchmark/runs/<run-id>/contract.json 并填写字段。
2. 按以下检查顺序执行，每个 PASS 必须有实际输出。证据与 run.json 放在同一个运行目录内，使用相对路径。
3. 使用 `node benchmark/scripts/check-delivery.mjs benchmark/runs/<run-id>/contract.json benchmark/runs/<run-id>/run.json benchmark/runs/<run-id>/summary.json`。
4. 退出码 0 表示线上用户路径验收通过；1 表示未完成或失败；2 表示合同/输入错误。输出文件不可覆盖。

| ID | method | 证据 |
| --- | --- | --- |
| local-tests | local | 相关测试命令、退出码和完整结果 |
| local-build | local | 最终版本构建日志及退出码 |
| release-receipt | deployment | 精确版本发布成功回执；仅拉取 SHA 不算成功 |
| online-version | api | 线上实际版本与目标版本核对记录 |
| online-api | api | 真实学生身份读取目标课程和教材关联的响应 |
| course-visible | browser | 学生列表可见目标教材 |
| course-open | browser | 点击目标卡片并进入正确课程 |
| lesson-open | browser | 打开课时，验证本次应展示的内容 |
| rag-answer | browser | 在该课程提问并验证回答、实际教材来源 |
| source-open | browser | 点击来源并核对原文支持答案 |

## run.json 格式

```json
{
  "schemaVersion": 1,
  "runId": "唯一运行编号",
  "contractSha256": "contract.json 文件字节的 SHA-256",
  "target": "复制合同完整 target 对象（不是字符串）",
  "startedAt": "ISO 时间",
  "deployedAt": "部署成功的 ISO 时间，未部署则省略",
  "checks": [
    {
      "id": "course-visible",
      "status": "PASS",
      "method": "browser",
      "observedAt": "ISO 时间",
      "summary": "实际核对的教材、册次及可见结果",
      "role": "student",
      "url": "目标站点的实际页面 URL",
      "artifacts": [
        { "kind": "screenshot", "path": "course.png", "sha256": "该文件 SHA-256" },
        { "kind": "trace", "path": "browser-result.json", "sha256": "该文件 SHA-256" }
      ]
    }
  ]
}
```

实际 target 必须为对象。缺检查、NOT_TESTED、BLOCKED、缺证据均不能通过；FAIL 保留失败状态。浏览器检查必须附截图和操作记录。只读健康接口不替代学生操作。

## 自动化边界

当前实现是统一证据门禁，不是已接入所有环境的全自动浏览器执行器。Agent 仍需调用项目测试、登录受控学生身份并执行浏览器操作。文件存在和哈希一致只能证明证据完整，不能证明内容真实或截图语义正确；测试执行器、独立复核及抽查仍需检查证据内容。不可手写假 PASS。

后续接入自动适配器时，固定同一合同、保留原始回执、限制超时与重试，最多三轮自动修复。金标和通过标准不得随失败被自动放宽。

## 状态

INCOMPLETE → LOCAL_VERIFIED → DEPLOYED_PENDING_ACCEPTANCE → ONLINE_ACCEPTED。
任何显式失败为 FAILED。界面验收受阻时保留具体原因，不能称上线验收完成。ONLINE_ACCEPTED 只覆盖该合同定义的功能；整本教材质量独立记录。
