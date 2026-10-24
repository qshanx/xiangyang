# 错题辅导输入区留白验收证据

关联 #1066；范围为学习地图分步解题 Spec 的 AC-03。

## 版本与环境

- 正式 CI 受测提交：`d590c3dd180c8b2b11d2072a5530a9b75a847b29`。源码指纹如下；后续证据文档提交不改变这些源码。
- frontend/src/views/student/WrongQuestionCoach.vue: `79455adcbeeafa16f4cec04c9bcb307f948cdfff`
- frontend/src/views/student/WrongQuestionCoach.css: `bf01b3ae5534848186e91fef6cf2bd1ded401825`
- frontend/test/wrong-question-coach-entry.browser.integration.spec.mjs: `8c869e3395aab92ffdaa57c821f9ab20bb1805b8`
- computer use 截图与测量来自本聊天隔离 staging 的错题 287（合成测试记录），由 `local-staging.sh start --owner issue:1055` 启动。拍摄时基线为 2ffa5692 加这三个文件的本轮修改，随后原样提交为上述源码指纹；同步的 main 没有改变其他前端运行源码。此为同字节源码的本地验收，不冒充提交后重新部署或线上验收。
- 本地数据库来源为此前已恢复的隔离快照，不将它写成此次生产同步；没有使用生产浏览器或真实 ASR 来替代确定性回归。

## 实际浏览器测量

从错题辅导页检查五种尺寸；正常输入框下没有常驻重复说明及额外空占位。

| 宽度 | 输入卡到底部边距 | 横向溢出 | 输入可见 | 分步入口在输入上方 |
| --- | --- | --- | --- | --- |
| 320 | 8px | 否 | 是 | 是 |
| 390 | 8px | 否 | 是 | 是 |
| 430 | 8px | 否 | 是 | 是 |
| 1024 | 6px | 否 | 是 | 是 |
| 1440 | 6px | 否 | 是 | 是 |

实际操作：分步入口进入第 1/10 步后返回；填入“留白验收草稿”时发送启用，清空后发送禁用。仅使用本次临时草稿，未从该手动步骤发送消息。

桌面输入区（只裁剪外围上下文，未编辑画面）：

![桌面输入区](coach-composer-spacing/desktop.png)

手机 390px：

![手机输入区](coach-composer-spacing/mobile.png)

## 正式 CI 原始结果摘录

命令：`bash scripts/local-ci.sh`；报告：`.runtime/local-ci/20261024-094702-70378/`；退出码 0，检查范围 frontend。

`frontend.log`：

```text
# tests 1151
# pass 724
# fail 0
# skipped 427
```

上述 427 项是需要专用集成条件的既有跳过项，不声明全量通过。前端构建成功。

`browser.log`：

```text
ok 343 - 学习输入框自动增高，粘贴和拖图可预览移除，默认流式且不显示开关
ok 349 - 三步保留右侧下一步与完成动作，操作区紧凑且桌面手机不溢出
ok 355 - 错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复
ok 356 - 错题教练按住空格录音，松开经真实 multipart 上传回填草稿
ok 392 - 聊天停止释放连接，重试复用身份，切换步骤保留服务端记录
# tests 400
# pass 400
# fail 0
# skipped 0
```

回复等待保护的实际执行是上述“聊天停止释放连接”用例：受控 HTTP SSE 保持连接，页面收到已保存的回复后点击输入行“停止”，连接关闭；重新回复复用命令身份，切阶段及刷新保留服务端记录。它验证等待时的操作，而非仅检查源码存在。语音用例使用确定性 ASR 接收器，录音上传、转写回填和手动发送通过；真实供应商 ASR 和手机真机不在本次局部修复的验收声明中。

首轮独立评审在同一源码上未发现代码缺陷，但因证据仅在快照外而判为 not_verified，原记录保留于 `.runtime/pr-agent-review/d590c3dd180c8b2b11d2072a5530a9b75a847b29-1792806454043/`。本文件将必要执行结果与截图纳入待审快照；最终是否通过由独立复审决定。服务器人工验收仍待阿磊操作，不关闭父 Issue。
