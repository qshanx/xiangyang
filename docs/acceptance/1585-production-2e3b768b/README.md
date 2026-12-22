# 学生电脑端正式站验收 · 关联 #1585

[需求](https://github.com/qshanx/xiangyang/issues/1585) · [发布回执](https://github.com/qshanx/xiangyang/issues/1585#issuecomment-7948851054) · [正式版源代码](https://github.com/qshanx/xiangyang/commit/2e3b768bf37ece57b96721af4920f82fc4f8c912)

2026 年 12 月 22 日，北京时间。使用已核实的专用测试账号。题图为非敏感的几何合成样例，原始 PNG 共 14,551,025 字节，2690 × 1800 像素。全程只测电脑浏览器。下列图片仅截取合成题和相关操作，未收录账号、邀请码、通讯信息或其他同学的内容。

本次补图在后续批次 `224f2ba3` 完成。[查看刷新后的题图](./legacy-reload.jpg) · [回到错题本再打开](./legacy-reopen.jpg)。下文按实际操作时间区分两次发布。

## 首轮实际操作

19:43 至 20:00，Chrome 1800 × 966。[开始时](./before.json)与[结束时](./after.json)读到的前端和后端提交一致，均为 `2e3b768bf37ece57b96721af4920f82fc4f8c912`。

- 两处头像均有「加入教学班」「我的教学班」「个人中心」。首页和学习教练点加入后，空白邀请码框自动聚焦。个人中心和教学班列表可达，列表刷新可用。
- 原浏览器曾主动选绿。改成蓝色刷新仍为蓝色，恢复绿色刷新后保留绿色。没有清空已有偏好。无偏好下的电脑默认蓝由[部署前独立检查](https://github.com/qshanx/xiangyang/issues/1585#issuecomment-7944681430)和[本版主题规则](https://github.com/qshanx/xiangyang/blob/2e3b768bf37ece57b96721af4920f82fc4f8c912/frontend/src/modules/student-style-theme.ts#L32-L34)覆盖。
- 普通学习教练完成一次真实英文问答。刷新后同一会话仍为一问一答。切换朗读选项可展开和收起，点「自己试一题」只填草稿。尝试离开时选择继续编辑，草稿还在。选句后输入框只引用选中例句，撤销后回到空白。未验音频播放。

| 操作 | 线上局部画面 |
| --- | --- |
| 朗读与换例相邻 | ![英文答复快捷行](./order.jpg) |
| 练习内容填入输入框 | ![练习草稿](./exercise.jpg) |
| 选句提问 | ![选中例句产生的草稿](./selection.jpg) |

## 普通教练带图问答

约 19:56 选中指定 PNG 一次，页面显示 JPEG 662.6 KB。预览并放大，发送一次。教练读出 3、4、7 厘米，解释两条短边之和等于长边，无法围成三角形，并读到末行的 6 厘米附问。同一会话刷新后，问题、答案及图片均能读回。放大图自然尺寸为 2690 × 1800，题干、三条线段、数字和附问均能看清。

![正式站教练刷新后放大的合成题图](./coach-read.jpg)

662.6 KB 是[附件栏的四舍五入显示值](https://github.com/qshanx/xiangyang/blob/2e3b768bf37ece57b96721af4920f82fc4f8c912/frontend/src/views/student/AiTeacher.vue#L2475-L2479)。此轮未抓取请求内容，未核精确接收字节或含表单的请求总量。页面回看时英文和带图回答均已生成，分别距点击约 11.9 秒和 20.4 秒，未测首字延迟。

### 错题本新拍题

北京时间 20:24–20:34，前后端仍为 `2e3b768b`。从错题本点「拍题 → 解题」，同一张 14.55 MB PNG 只选一次。核对[上传预览](./preview.jpg)和[识别结果](./recognition.jpg)，两问均正确识别。点「开始学习」，重载后再从本次上传点「继续学习」，同题、首步进度和讲解保留了一份。[重进后放大的图片](./photo-reopen.jpg)显示 2690 × 1800，大小数字、线段和底部附问清楚。页面未显示精确接收字节或表单总量。

**讲解正确性未通过。** 首问 3、4、7 厘米不能成三角形，讲解正确。附问把第三根改成 6 厘米，实际页面却写了 [3＋4＝6，并说仍不能围成三角形](./math-error.jpg)。应当是 3＋4＝7＞6，可以围成三角形。刷新和重进后仍见同一处错误。识别题干无误，出错发生在进入学习后的讲解。现有证据没有证明错误是这次界面改动引入的，也没有证明后续版本已纠正。

### 首次出题未收录的原因

原测试账号的错题本未发现匹配样图的无图题。经本人确认，使用专用测试学生在普通教练请求同题。收到的单选题按钮为「确认并继续」。错选「能围成三角形」并提交一次，教练[指出判断错误](./answer.jpg)。重开后回显「已保存这组回答」，没有「已加入错题本」。错题本刷新后总数未增加，逐页核对也没有这道题。没有拿其他题补传。

核对该发布版发现，[互动卡](https://github.com/qshanx/xiangyang/blob/2e3b768bf37ece57b96721af4920f82fc4f8c912/frontend/src/components/student/CoachAgentCard.vue#L23-L25)和[有「提交答案」的原生题卡](https://github.com/qshanx/xiangyang/blob/2e3b768bf37ece57b96721af4920f82fc4f8c912/frontend/src/views/student/AiTeacher.vue#L398-L403)走两种提交方式。前者的提交不满足[独立核对后自动入本的条件](https://github.com/qshanx/xiangyang/blob/2e3b768bf37ece57b96721af4920f82fc4f8c912/backend/src/student/student.service.ts#L1597-L1609)。保留原判分和收录规则。

### 从正式单选题进入错题本补图

20:48:14 在 1800 × 896 的电脑窗口使用同一专用测试学生和原会话，[操作前前后端版本](./legacy-before.json)均为 `224f2ba338cf0cdac3db1bdd49a0eb16edd47772`。先核对错题本未收录同题，再按新增许可只追加一次 [3、4、7 厘米小棒的四选一](./legacy-native.jpg)。选 A，点一次「提交答案」，系统[独立核对参考答案为 B，并显示「已加入错题本」](./legacy-collected.jpg)。此前的组合互动卡未重复作答。

从错题本点这道题的「跟着学习」，[原题面板提示尚无原图](./legacy-empty.jpg)。选择指定的 14,551,025 字节 PNG 一次，页面[自动优化并等待确认](./legacy-confirm.jpg)，显示 **13.9 MB → 564 KB**。[放大预览](./legacy-preview.jpg)能读清标题、三根线段和最下方的 6 厘米附问。核对后点击一次「确认补传原图」。

原文件按十进制计为 14.55 MB，页面[按 1024 换算](https://github.com/qshanx/xiangyang/blob/224f2ba338cf0cdac3db1bdd49a0eb16edd47772/frontend/src/views/student/components/WrongQuestionSourceImage.vue#L194-L196)，大图显示一位小数，小图按 KB 向上取整。564 KB 是待传图片的界面值，不能当成精确请求字节。

刷新同题后，[放大查看的图片](./legacy-reload.jpg)仍为 **2690 × 1800**，3、4、7 厘米和底部小字清晰。保存前和刷新后两份 907 × 607 的放大截图逐字节相同。这项比较针对屏幕截图，不代表重新编码的题图与原始 PNG 文件相同。未从正式站取得图片或上传请求的精确字节数。

退出跟学，从错题本列表[再次打开本题](./legacy-reopen.jpg)，原图仍只有一张。原答 A、参考 B、原讲解、学习地图第 1 步和继续入口都还在，累计错误仍为 1 次。[20:57:50 结束时的版本](./legacy-after.json)与开始时一致。实测的是本次通过正常判题新收录的无图错题，走「补传原图」入口。没有借用其他历史存量题，也没有重新答题或重复上传。

### 验收边界

教师看板已有班级，创建入口与已授权班级名册在同页，自动审批拒绝了可能显示其他成员的操作。根据本人最新决定停止建班，不进名册，未新建教学班或确认加入。正式首页与教练的菜单和跳转均已实测。

20:39 已核实专用 Chrome 学生端小窗口为 1080 × 860、处于前台，打开「今日学习」，右上角头像入口可见。[后续批次](https://github.com/qshanx/xiangyang/issues/1543#issuecomment-7951093878)于 20:35:50 完成发布。20:40 另从项目正式版本入口回读，前后端均为 [`224f2ba33`](https://github.com/qshanx/xiangyang/commit/224f2ba338cf0cdac3db1bdd49a0eb16edd47772)。已核提交历史包含本次 `2e3b768b`。头像菜单、主题、普通教练及原图补传组件均随版保留。上方各项按操作时实际版本记录。未改线上讲解、历史题或已有偏好，未代替人工验收。

### 拍题讲解排查

- 正式站识别页面完整显示 3、4、7 厘米以及「换成 6 厘米」。主问对，附问的等式和结论均错。第一次显示与重进画面一致，上传和识别通过，讲解正确性未过。
- 在发生错误的版本，普通拍题的[学习地图生成](https://github.com/qshanx/xiangyang/blob/2e3b768bf37ece57b96721af4920f82fc4f8c912/backend/src/student/student-wrong-question-ai-analysis.service.ts#L1499-L1546)有特定来源核对。[通用完成检查](https://github.com/qshanx/xiangyang/blob/2e3b768bf37ece57b96721af4920f82fc4f8c912/backend/src/student/student-wrong-question-ai-analysis.service.ts#L2381-L2387)检查正文、标题与公式闭合，不能识别这处等式矛盾。[会话保存](https://github.com/qshanx/xiangyang/blob/2e3b768bf37ece57b96721af4920f82fc4f8c912/backend/src/student/question-coaching/question-coaching.service.ts#L158-L188)会保留生成的结果。未读取生产私有日志，不能进一步归因到某个模型。
- 建议单独验证「拍题 → 解题 → 开始学习 → 刷新」一条路径。若讲解中可确定的数值等式互相矛盾，要求重新核算并返回完整讲解，仍矛盾时保留题图和已有学习状态，提供重试。要区分原题引用、学生原作答、反例和讲解自己的断言。未替换模型答案，未改既有会话，没有把这个建议写成已修复。
