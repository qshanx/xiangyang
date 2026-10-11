npm notice run xiangyang-frontend@1.0.0 test:ci
npm notice run node scripts/run-ci-tests.js
TAP version 13
# Subtest: one turn records user wait milestones without answer content
ok 1 - one turn records user wait milestones without answer content
  ---
  duration_ms: 3.373917
  type: 'test'
  ...
# Subtest: fallback and missing content retain separate outcome and null milestones
ok 2 - fallback and missing content retain separate outcome and null milestones
  ---
  duration_ms: 0.177541
  type: 'test'
  ...
# Subtest: 完整 short_answer 解答题按普通正文呈现而不是题卡失败
ok 3 - 完整 short_answer 解答题按普通正文呈现而不是题卡失败
  ---
  duration_ms: 0.899125
  type: 'test'
  ...
# Subtest: 完整 essay 解答题按普通正文呈现而不是题卡失败
ok 4 - 完整 essay 解答题按普通正文呈现而不是题卡失败
  ---
  duration_ms: 0.590208
  type: 'test'
  ...
# Subtest: 完整 open 解答题按普通正文呈现而不是题卡失败
ok 5 - 完整 open 解答题按普通正文呈现而不是题卡失败
  ---
  duration_ms: 0.199334
  type: 'test'
  ...
# Subtest: 完整 open_ended 解答题按普通正文呈现而不是题卡失败
ok 6 - 完整 open_ended 解答题按普通正文呈现而不是题卡失败
  ---
  duration_ms: 0.079959
  type: 'test'
  ...
# Subtest: 完整 written_response 解答题按普通正文呈现而不是题卡失败
ok 7 - 完整 written_response 解答题按普通正文呈现而不是题卡失败
  ---
  duration_ms: 0.077084
  type: 'test'
  ...
# Subtest: 开放题保留前面的配图且不读取协议后的额外题目或答案
ok 8 - 开放题保留前面的配图且不读取协议后的额外题目或答案
  ---
  duration_ms: 0.19
  type: 'test'
  ...
# Subtest: 缺失题干、残缺选择题、未知类型或未完成协议不能降级成完整解答题
ok 9 - 缺失题干、残缺选择题、未知类型或未完成协议不能降级成完整解答题
  ---
  duration_ms: 1.163084
  type: 'test'
  ...
# Subtest: 普通解答题正文无需协议也能保持原样
ok 10 - 普通解答题正文无需协议也能保持原样
  ---
  duration_ms: 0.089833
  type: 'test'
  ...
# Subtest: AI 教练选择题协议只接受 A-D 四个选项
ok 11 - AI 教练选择题协议只接受 A-D 四个选项
  ---
  duration_ms: 4.735
  type: 'test'
  ...
# Subtest: AI 教练填空题协议可渲染输入框
ok 12 - AI 教练填空题协议可渲染输入框
  ---
  duration_ms: 0.256833
  type: 'test'
  ...
# Subtest: AI 教练作答以可见文字和可统计标记一起进入现有聊天记录
ok 13 - AI 教练作答以可见文字和可统计标记一起进入现有聊天记录
  ---
  duration_ms: 0.564167
  type: 'test'
  ...
# Subtest: AI 教练题目协议失真时不生成可交互题卡
ok 14 - AI 教练题目协议失真时不生成可交互题卡
  ---
  duration_ms: 0.084208
  type: 'test'
  ...
# Subtest: AI 教练回复出现多道题或无效协议时，只保留第一道有效题且不泄露协议原文
ok 15 - AI 教练回复出现多道题或无效协议时，只保留第一道有效题且不泄露协议原文
  ---
  duration_ms: 0.298166
  type: 'test'
  ...
# Subtest: 流式题卡标记尚未收齐时不泄露协议前缀
ok 16 - 流式题卡标记尚未收齐时不泄露协议前缀
  ---
  duration_ms: 1.009959
  type: 'test'
  ...
# Subtest: 真实题卡缺少公式结束符时仍完整渲染选项，不显示裸美元符号
ok 17 - 真实题卡缺少公式结束符时仍完整渲染选项，不显示裸美元符号
  ---
  duration_ms: 45.375625
  type: 'test'
  ...
# Subtest: 真实旧会话文字题与卡片重复时仅删除相同题目，保留讲解和提示
ok 18 - 真实旧会话文字题与卡片重复时仅删除相同题目，保留讲解和提示
  ---
  duration_ms: 2.318584
  type: 'test'
  ...
# Subtest: 题干或选项不同、协议未完成时不误删文字内容
ok 19 - 题干或选项不同、协议未完成时不误删文字内容
  ---
  duration_ms: 2.1765
  type: 'test'
  ...
# Subtest: 旧题去重兼容题干和选项折行，仍保留讲解与提示
ok 20 - 旧题去重兼容题干和选项折行，仍保留讲解与提示
  ---
  duration_ms: 0.657625
  type: 'test'
  ...
# Subtest: 旧题去重兼容常见问法改写，仍保留讲解与提示
ok 21 - 旧题去重兼容常见问法改写，仍保留讲解与提示
  ---
  duration_ms: 0.240375
  type: 'test'
  ...
# Subtest: 旧题去重兼容同行选项，仍保留讲解与提示
ok 22 - 旧题去重兼容同行选项，仍保留讲解与提示
  ---
  duration_ms: 0.182
  type: 'test'
  ...
# Subtest: 旧题去重兼容强调列表和Unicode指数，仍保留讲解与提示
ok 23 - 旧题去重兼容强调列表和Unicode指数，仍保留讲解与提示
  ---
  duration_ms: 0.568833
  type: 'test'
  ...
# Subtest: 否定、量词、数值和不同题意不因同组选项被删除
ok 24 - 否定、量词、数值和不同题意不因同组选项被删除
  ---
  duration_ms: 1.147833
  type: 'test'
  ...
# Subtest: 代码和图示内容不作为题目正文删除
ok 25 - 代码和图示内容不作为题目正文删除
  ---
  duration_ms: 0.144625
  type: 'test'
  ...
# Subtest: 同一回复中多份相同旧题均去重，保留中间讲解
ok 26 - 同一回复中多份相同旧题均去重，保留中间讲解
  ---
  duration_ms: 0.513292
  type: 'test'
  ...
# Subtest: 题干中的数字、坐标和数学条件变化必须保留正文
ok 27 - 题干中的数字、坐标和数学条件变化必须保留正文
  ---
  duration_ms: 0.576042
  type: 'test'
  ...
# Subtest: 删除题目正文不改变其余代码与图示的原始空行
ok 28 - 删除题目正文不改变其余代码与图示的原始空行
  ---
  duration_ms: 0.256834
  type: 'test'
  ...
# Subtest: Markdown缩进代码中的题目示例不参与去重
ok 29 - Markdown缩进代码中的题目示例不参与去重
  ---
  duration_ms: 0.135167
  type: 'test'
  ...
# Subtest: 题干与全部选项在同一行时也只展示题卡
ok 30 - 题干与全部选项在同一行时也只展示题卡
  ---
  duration_ms: 0.173333
  type: 'test'
  ...
# Subtest: 重复编号按消息恢复，刷新对象和插入历史不改变归属
ok 31 - 重复编号按消息恢复，刷新对象和插入历史不改变归属
  ---
  duration_ms: 2.676166
  type: 'test'
  ...
# Subtest: 旧格式答案不越过下一道同编号题，仍恢复紧随原题的答案
ok 32 - 旧格式答案不越过下一道同编号题，仍恢复紧随原题的答案
  ---
  duration_ms: 0.190042
  type: 'test'
  ...
# Subtest: 未保存消息按对象定位，不匹配其他题目的显式答案
ok 33 - 未保存消息按对象定位，不匹配其他题目的显式答案
  ---
  duration_ms: 0.127542
  type: 'test'
  ...
# Subtest: coach late responses are stale during and after an identity transition
ok 34 - coach late responses are stale during and after an identity transition
  ---
  duration_ms: 0.856625
  type: 'test'
  ...
# Subtest: auth store treats server activeRole as authority across login, restore and switch
ok 35 - auth store treats server activeRole as authority across login, restore and switch
  ---
  duration_ms: 2.777541
  type: 'test'
  ...
# Subtest: router restores the server session before checking exact active role
ok 36 - router restores the server session before checking exact active role
  ---
  duration_ms: 0.417417
  type: 'test'
  ...
# Subtest: 401 invalidation clears both browser credentials and live auth state
ok 37 - 401 invalidation clears both browser credentials and live auth state
  ---
  duration_ms: 0.572042
  type: 'test'
  ...
# Subtest: ordinary registration no longer offers an independent parent account
ok 38 - ordinary registration no longer offers an independent parent account
  ---
  duration_ms: 0.542208
  type: 'test'
  ...
# Subtest: 登录和注册页面不再提供短信验证码流程
ok 39 - 登录和注册页面不再提供短信验证码流程
  ---
  duration_ms: 1.666209
  type: 'test'
  ...
# Subtest: role switch UI replaces server credentials before reloading the new role side
ok 40 - role switch UI replaces server credentials before reloading the new role side
  ---
  duration_ms: 0.548125
  type: 'test'
  ...
# Subtest: 角色切换有禁用与读屏状态，修改密码统一走 authStore 登出
ok 41 - 角色切换有禁用与读屏状态，修改密码统一走 authStore 登出
  ---
  duration_ms: 3.653125
  type: 'test'
  ...
# Subtest: 会话失效后，较早的 restore、login 或角色切换响应都不能重新写回凭据
ok 42 - 会话失效后，较早的 restore、login 或角色切换响应都不能重新写回凭据
  ---
  duration_ms: 0.534958
  type: 'test'
  ...
# Subtest: 角色切换 transition 阻断切换前和切换中资源，只有成功的新会话可提交
ok 43 - 角色切换 transition 阻断切换前和切换中资源，只有成功的新会话可提交
  ---
  duration_ms: 0.550667
  type: 'test'
  ...
# Subtest: epoch gate 在 transition 和失效的同一调用栈同步通知订阅者
ok 44 - epoch gate 在 transition 和失效的同一调用栈同步通知订阅者
  ---
  duration_ms: 0.369333
  type: 'test'
  ...
# Subtest: 角色切换 transition 只允许 active-role 请求，完成或失效后普通请求恢复
ok 45 - 角色切换 transition 只允许 active-role 请求，完成或失效后普通请求恢复
  ---
  duration_ms: 0.097167
  type: 'test'
  ...
# Subtest: drafts isolate text and attachments and stale current cache does not warn after sending
ok 46 - drafts isolate text and attachments and stale current cache does not warn after sending
  ---
  duration_ms: 3.187084
  type: 'test'
  ...
# Subtest: project revision updates materials while preserving text and attachment drafts
ok 47 - project revision updates materials while preserving text and attachment drafts
  ---
  duration_ms: 0.884625
  type: 'test'
  ...
# Subtest: overlapping uploads remain busy until both finish; partial failures preserve successful files
ok 48 - overlapping uploads remain busy until both finish; partial failures preserve successful files
  ---
  duration_ms: 0.792167
  type: 'test'
  ...
# Subtest: navigation discards late uploads and their errors
ok 49 - navigation discards late uploads and their errors
  ---
  duration_ms: 0.41425
  type: 'test'
  ...
# Subtest: identity discards late uploads and their errors
ok 50 - identity discards late uploads and their errors
  ---
  duration_ms: 0.900375
  type: 'test'
  ...
# Subtest: dispose discards late uploads and their errors
ok 51 - dispose discards late uploads and their errors
  ---
  duration_ms: 0.33825
  type: 'test'
  ...
# Subtest: account change clears every saved draft; clear conversations leaves live composer intact
ok 52 - account change clears every saved draft; clear conversations leaves live composer intact
  ---
  duration_ms: 0.316625
  type: 'test'
  ...
# Subtest: project/history navigation preserves instruction undefined
ok 53 - project/history navigation preserves instruction undefined
  ---
  duration_ms: 23.618083
  type: 'test'
  ...
# Subtest: project/history navigation preserves instruction null
ok 54 - project/history navigation preserves instruction null
  ---
  duration_ms: 5.285666
  type: 'test'
  ...
# Subtest: project/history navigation preserves instruction 只给提示
ok 55 - project/history navigation preserves instruction 只给提示
  ---
  duration_ms: 0.289875
  type: 'test'
  ...
# Subtest: project version refresh retains instruction semantics undefined
ok 56 - project version refresh retains instruction semantics undefined
  ---
  duration_ms: 0.129625
  type: 'test'
  ...
# Subtest: project version refresh retains instruction semantics null
ok 57 - project version refresh retains instruction semantics null
  ---
  duration_ms: 0.060334
  type: 'test'
  ...
# Subtest: project version refresh retains instruction semantics 只给提示
ok 58 - project version refresh retains instruction semantics 只给提示
  ---
  duration_ms: 0.058458
  type: 'test'
  ...
# Subtest: instruction-only drafts warn on leave and are cleared by send/account disposal
ok 59 - instruction-only drafts warn on leave and are cleared by send/account disposal
  ---
  duration_ms: 0.536583
  type: 'test'
  ...
# Subtest: successful creation forgets only its project override; another project draft remains
ok 60 - successful creation forgets only its project override; another project draft remains
  ---
  duration_ms: 0.273875
  type: 'test'
  ...
# (node:96689) ExperimentalWarning: The MockTimers API is an experimental feature and might change at any time
# (Use `node --trace-warnings ...` to show where the warning was created)
# Subtest: dispose during first probe never schedules another poll or recovery
ok 61 - dispose during first probe never schedules another poll or recovery
  ---
  duration_ms: 1.460292
  type: 'test'
  ...
# Subtest: identity during first probe never schedules another poll or recovery
ok 62 - identity during first probe never schedules another poll or recovery
  ---
  duration_ms: 0.266459
  type: 'test'
  ...
# Subtest: start/retry are single-flight and schedule from completion, not fixed intervals
ok 63 - start/retry are single-flight and schedule from completion, not fixed intervals
  ---
  duration_ms: 0.481666
  type: 'test'
  ...
# Subtest: probe timeout aborts; late failure cannot replace a successful later recovery
ok 64 - probe timeout aborts; late failure cannot replace a successful later recovery
  ---
  duration_ms: 0.333458
  type: 'test'
  ...
# Subtest: healthy probe alone does not refresh data or report recovery
ok 65 - healthy probe alone does not refresh data or report recovery
  ---
  duration_ms: 0.368541
  type: 'test'
  ...
# Subtest: failed data recovery stays distinct and only a successful retry announces recovery
ok 66 - failed data recovery stays distinct and only a successful retry announces recovery
  ---
  duration_ms: 0.322291
  type: 'test'
  ...
# Subtest: dispose during recovery blocks late success
ok 67 - dispose during recovery blocks late success
  ---
  duration_ms: 0.224458
  type: 'test'
  ...
# Subtest: identity during recovery blocks late success
ok 68 - identity during recovery blocks late success
  ---
  duration_ms: 0.203917
  type: 'test'
  ...
# Subtest: timeout during recovery blocks late success
ok 69 - timeout during recovery blocks late success
  ---
  duration_ms: 0.324459
  type: 'test'
  ...
# Subtest: a later page-data failure requests recovery on the next scheduled probe
ok 70 - a later page-data failure requests recovery on the next scheduled probe
  ---
  duration_ms: 0.484334
  type: 'test'
  ...
# Subtest: cancelled session refresh cannot apply late list or model changes
ok 71 - cancelled session refresh cannot apply late list or model changes
  ---
  duration_ms: 0.607167
  type: 'test'
  ...
# Subtest: long first questions become a readable first-clause topic; short custom titles survive
ok 72 - long first questions become a readable first-clause topic; short custom titles survive
  ---
  duration_ms: 11.035167
  type: 'test'
  ...
# Subtest: quoted followup preserves selected text, bounds context and requests a concise explanation
ok 73 - quoted followup preserves selected text, bounds context and requests a concise explanation
  ---
  duration_ms: 0.161584
  type: 'test'
  ...
# Subtest: editing preserves Shift+Enter and IME composition, only plain Enter sends
ok 74 - editing preserves Shift+Enter and IME composition, only plain Enter sends
  ---
  duration_ms: 36.935833
  type: 'test'
  ...
# Subtest: edited re-question preserves history and forwards original attachments without using composer draft
ok 75 - edited re-question preserves history and forwards original attachments without using composer draft
  ---
  duration_ms: 6.859125
  type: 'test'
  ...
# Subtest: selecting the current loaded conversation closes the narrow-screen history panel
ok 76 - selecting the current loaded conversation closes the narrow-screen history panel
  ---
  duration_ms: 14.452708
  type: 'test'
  ...
# Subtest: draft protection adds an unsaved edit to composer-owned drafts
ok 77 - draft protection adds an unsaved edit to composer-owned drafts
  ---
  duration_ms: 3.944458
  type: 'test'
  ...
# Subtest: refresh warning only prevents unloading when unsent content exists
ok 78 - refresh warning only prevents unloading when unsent content exists
  ---
  duration_ms: 2.294792
  type: 'test'
  ...
# Subtest: leaving stays on cancel and only proceeds after explicit confirmation
ok 79 - leaving stays on cancel and only proceeds after explicit confirmation
  ---
  duration_ms: 4.578167
  type: 'test'
  ...
# Subtest: coach sidebar preserves leave guards, but re-entering a history URL creates a fresh draft
ok 80 - coach sidebar preserves leave guards, but re-entering a history URL creates a fresh draft
  ---
  duration_ms: 7.458792
  type: 'test'
  ...
# Subtest: one identity transition invalidates both coach histories/model writes and the live wrongbook stream
ok 81 - one identity transition invalidates both coach histories/model writes and the live wrongbook stream
  ---
  duration_ms: 21.632792
  type: 'test'
  ...
# Subtest: disposing coach leaves the other module's identity listener active
ok 82 - disposing coach leaves the other module's identity listener active
  ---
  duration_ms: 0.446541
  type: 'test'
  ...
# Subtest: disposing stream leaves the other module's identity listener active
ok 83 - disposing stream leaves the other module's identity listener active
  ---
  duration_ms: 0.46525
  type: 'test'
  ...
# Subtest: empty conversation updates normalized materials; existing history confirms and creates
ok 84 - empty conversation updates normalized materials; existing history confirms and creates
  ---
  duration_ms: 1.963833
  type: 'test'
  ...
# Subtest: draft selection makes no request; same selection closes as unchanged
ok 85 - draft selection makes no request; same selection closes as unchanged
  ---
  duration_ms: 0.17975
  type: 'test'
  ...
# Subtest: learning round creates for existing history even with the same materials, without duplicate confirmation
ok 86 - learning round creates for existing history even with the same materials, without duplicate confirmation
  ---
  duration_ms: 0.098083
  type: 'test'
  ...
# Subtest: cancel leaves context intact; server conflict shares creation and does not report null as success
ok 87 - cancel leaves context intact; server conflict shares creation and does not report null as success
  ---
  duration_ms: 0.293209
  type: 'test'
  ...
# Subtest: navigation fences a late material update
ok 88 - navigation fences a late material update
  ---
  duration_ms: 0.35625
  type: 'test'
  ...
# Subtest: identity fences a late material update
ok 89 - identity fences a late material update
  ---
  duration_ms: 0.156834
  type: 'test'
  ...
# Subtest: dispose fences a late material update
ok 90 - dispose fences a late material update
  ---
  duration_ms: 0.10275
  type: 'test'
  ...
# Subtest: update or creation failure preserves selection and releases busy state
ok 91 - update or creation failure preserves selection and releases busy state
  ---
  duration_ms: 0.273333
  type: 'test'
  ...
# Subtest: student labels hide only approved provider annotations
ok 92 - student labels hide only approved provider annotations
  ---
  duration_ms: 3.660666
  type: 'test'
  ...
# Subtest: unconfirmed versions and meaningful variants are preserved
ok 93 - unconfirmed versions and meaningful variants are preserved
  ---
  duration_ms: 0.391959
  type: 'test'
  ...
# Subtest: refresh started before model switch cannot overwrite selection or cached session
ok 94 - refresh started before model switch cannot overwrite selection or cached session
  ---
  duration_ms: 1.755583
  type: 'test'
  ...
# Subtest: refresh started during model write remains stale after completion
ok 95 - refresh started during model write remains stale after completion
  ---
  duration_ms: 0.214375
  type: 'test'
  ...
# Subtest: model write failure preserves previous selection and releases switch control
ok 96 - model write failure preserves previous selection and releases switch control
  ---
  duration_ms: 0.322292
  type: 'test'
  ...
# Subtest: older list response cannot overwrite newer refresh
ok 97 - older list response cannot overwrite newer refresh
  ---
  duration_ms: 0.216958
  type: 'test'
  ...
# Subtest: A history arriving after B cannot replace B messages, model or metadata
ok 98 - A history arriving after B cannot replace B messages, model or metadata
  ---
  duration_ms: 0.543291
  type: 'test'
  ...
# Subtest: starting a project draft invalidates old history and list
ok 99 - starting a project draft invalidates old history and list
  ---
  duration_ms: 0.427041
  type: 'test'
  ...
# Subtest: history failure blocks sending state until successful retry
ok 100 - history failure blocks sending state until successful retry
  ---
  duration_ms: 0.394292
  type: 'test'
  ...
# Subtest: late failure from a previous conversation does not report current history failure
ok 101 - late failure from a previous conversation does not report current history failure
  ---
  duration_ms: 0.446625
  type: 'test'
  ...
# Subtest: model choice during history loading survives history completion
ok 102 - model choice during history loading survives history completion
  ---
  duration_ms: 0.377
  type: 'test'
  ...
# Subtest: identity change clears old account state and rejects in-flight results
ok 103 - identity change clears old account state and rejects in-flight results
  ---
  duration_ms: 0.355125
  type: 'test'
  ...
# Subtest: dispose prevents late mutation and unsubscribes account listener
ok 104 - dispose prevents late mutation and unsubscribes account listener
  ---
  duration_ms: 0.1145
  type: 'test'
  ...
# Subtest: draft model selection needs no write and invalidates old refresh
ok 105 - draft model selection needs no write and invalidates old refresh
  ---
  duration_ms: 0.088917
  type: 'test'
  ...
# Subtest: missing selected session clears history; failed list preserves existing data
ok 106 - missing selected session clears history; failed list preserves existing data
  ---
  duration_ms: 0.113333
  type: 'test'
  ...
# (node:96720) ExperimentalWarning: The MockTimers API is an experimental feature and might change at any time
# (Use `node --trace-warnings ...` to show where the warning was created)
# Subtest: close A then open B: stale result neither overwrites B nor ends its loading
ok 107 - close A then open B: stale result neither overwrites B nor ends its loading
  ---
  duration_ms: 36.029958
  type: 'test'
  ...
# Subtest: newest response wins across both readers even when older request fails last
ok 108 - newest response wins across both readers even when older request fails last
  ---
  duration_ms: 0.314375
  type: 'test'
  ...
# Subtest: close isolates late docx responses
ok 109 - close isolates late docx responses
  ---
  duration_ms: 1.628375
  type: 'test'
  ...
# Subtest: close isolates late pdf responses
ok 110 - close isolates late pdf responses
  ---
  duration_ms: 0.874958
  type: 'test'
  ...
# Subtest: identity isolates late docx responses
ok 111 - identity isolates late docx responses
  ---
  duration_ms: 1.674708
  type: 'test'
  ...
# Subtest: identity isolates late pdf responses
ok 112 - identity isolates late pdf responses
  ---
  duration_ms: 0.387958
  type: 'test'
  ...
# Subtest: dispose isolates late docx responses
ok 113 - dispose isolates late docx responses
  ---
  duration_ms: 1.393459
  type: 'test'
  ...
# Subtest: dispose isolates late pdf responses
ok 114 - dispose isolates late pdf responses
  ---
  duration_ms: 0.315875
  type: 'test'
  ...
# Subtest: historical text and PDF preserve version; PDF window reserved before I/O and URL released on disposal
ok 115 - historical text and PDF preserve version; PDF window reserved before I/O and URL released on disposal
  ---
  duration_ms: 6.929542
  type: 'test'
  ...
# Subtest: HTTP 403 is visible as failed; reopening can recover
ok 116 - HTTP 403 is visible as failed; reopening can recover
  ---
  duration_ms: 0.289125
  type: 'test'
  ...
# Subtest: HTTP 500 is visible as failed; reopening can recover
ok 117 - HTTP 500 is visible as failed; reopening can recover
  ---
  duration_ms: 0.101875
  type: 'test'
  ...
# Subtest: malformed content is a failure instead of an empty successful preview
ok 118 - malformed content is a failure instead of an empty successful preview
  ---
  duration_ms: 0.099667
  type: 'test'
  ...
# Subtest: blocked popup reports failure without starting file request
ok 119 - blocked popup reports failure without starting file request
  ---
  duration_ms: 0.0665
  type: 'test'
  ...
# Subtest: opening an image cancels text work; attachment PDF retains direct URL behavior
ok 120 - opening an image cancels text work; attachment PDF retains direct URL behavior
  ---
  duration_ms: 0.091458
  type: 'test'
  ...
# Subtest: PDF object URL expires once after ten minutes
ok 121 - PDF object URL expires once after ten minutes
  ---
  duration_ms: 0.390458
  type: 'test'
  ...
# Subtest: project:9: retries preserve command identity and accept one atomic snapshot
ok 122 - project:9: retries preserve command identity and accept one atomic snapshot
  ---
  duration_ms: 5.681583
  type: 'test'
  ...
# Subtest: materials:1: retries preserve command identity and accept one atomic snapshot
ok 123 - materials:1: retries preserve command identity and accept one atomic snapshot
  ---
  duration_ms: 0.867833
  type: 'test'
  ...
# Subtest: scoped:project:null: retries preserve command identity and accept one atomic snapshot
ok 124 - scoped:project:null: retries preserve command identity and accept one atomic snapshot
  ---
  duration_ms: 3.728584
  type: 'test'
  ...
# Subtest: changed creation input gets a new command identity
ok 125 - changed creation input gets a new command identity
  ---
  duration_ms: 10.607458
  type: 'test'
  ...
# Subtest: identity prevents a late creation from replacing the current selection
ok 126 - identity prevents a late creation from replacing the current selection
  ---
  duration_ms: 0.5695
  type: 'test'
  ...
# Subtest: reset prevents a late creation from replacing the current selection
ok 127 - reset prevents a late creation from replacing the current selection
  ---
  duration_ms: 0.772875
  type: 'test'
  ...
# Subtest: open prevents a late creation from replacing the current selection
ok 128 - open prevents a late creation from replacing the current selection
  ---
  duration_ms: 3.386958
  type: 'test'
  ...
# Subtest: dispose prevents a late creation from replacing the current selection
ok 129 - dispose prevents a late creation from replacing the current selection
  ---
  duration_ms: 1.752417
  type: 'test'
  ...
# Subtest: old failed request cannot clear a new identity creation or surface its error
ok 130 - old failed request cannot clear a new identity creation or surface its error
  ---
  duration_ms: 11.409833
  type: 'test'
  ...
# Subtest: a distinct concurrent creation is not mistaken for the in-flight request
ok 131 - a distinct concurrent creation is not mistaken for the in-flight request
  ---
  duration_ms: 8.431834
  type: 'test'
  ...
# Subtest: latest page then older pages deduplicate without replacing newly appended replies
ok 132 - latest page then older pages deduplicate without replacing newly appended replies
  ---
  duration_ms: 3.700375
  type: 'test'
  ...
# Subtest: failed older request retains content and retries same cursor; repeated cursor fails closed
ok 133 - failed older request retains content and retries same cursor; repeated cursor fails closed
  ---
  duration_ms: 0.947166
  type: 'test'
  ...
# Subtest: open isolates a late older page
ok 134 - open isolates a late older page
  ---
  duration_ms: 0.482083
  type: 'test'
  ...
# Subtest: reset isolates a late older page
ok 135 - reset isolates a late older page
  ---
  duration_ms: 0.490708
  type: 'test'
  ...
# Subtest: identity isolates a late older page
ok 136 - identity isolates a late older page
  ---
  duration_ms: 0.854292
  type: 'test'
  ...
# Subtest: dispose isolates a late older page
ok 137 - dispose isolates a late older page
  ---
  duration_ms: 0.627917
  type: 'test'
  ...
# Subtest: remove fences list reads before and during the mutation
ok 138 - remove fences list reads before and during the mutation
  ---
  duration_ms: 8.825667
  type: 'test'
  ...
# Subtest: clear fences list reads before and during the mutation
ok 139 - clear fences list reads before and during the mutation
  ---
  duration_ms: 0.936292
  type: 'test'
  ...
# Subtest: rename fences list reads before and during the mutation
ok 140 - rename fences list reads before and during the mutation
  ---
  duration_ms: 0.797875
  type: 'test'
  ...
# Subtest: failed deletion preserves selected conversation and history
ok 141 - failed deletion preserves selected conversation and history
  ---
  duration_ms: 0.436875
  type: 'test'
  ...
# Subtest: deleting current conversation resets history but deleting another preserves it
ok 142 - deleting current conversation resets history but deleting another preserves it
  ---
  duration_ms: 11.320583
  type: 'test'
  ...
# Subtest: identity discards late mutation results and errors
ok 143 - identity discards late mutation results and errors
  ---
  duration_ms: 1.941208
  type: 'test'
  ...
# Subtest: dispose discards late mutation results and errors
ok 144 - dispose discards late mutation results and errors
  ---
  duration_ms: 0.92025
  type: 'test'
  ...
# Subtest: overlapping writes are not sent concurrently
ok 145 - overlapping writes are not sent concurrently
  ---
  duration_ms: 2.627458
  type: 'test'
  ...
# Subtest: a fresh list after mutation is accepted and clears the pending flag
ok 146 - a fresh list after mutation is accepted and clears the pending flag
  ---
  duration_ms: 3.270792
  type: 'test'
  ...
# Subtest: an old identity success cannot clear a new identity pending mutation
ok 147 - an old identity success cannot clear a new identity pending mutation
  ---
  duration_ms: 2.8975
  type: 'test'
  ...
# Subtest: a list that completes during a pending rename cannot replace its target
ok 148 - a list that completes during a pending rename cannot replace its target
  ---
  duration_ms: 0.225166
  type: 'test'
  ...
# Subtest: deletion reports the selection at confirmation, not at request start
ok 149 - deletion reports the selection at confirmation, not at request start
  ---
  duration_ms: 0.158334
  type: 'test'
  ...
# Subtest: 学习行动只接收服务端权威状态，并拒绝伪造提醒或额外状态
ok 150 - 学习行动只接收服务端权威状态，并拒绝伪造提醒或额外状态
  ---
  duration_ms: 4.248959
  type: 'test'
  ...
# Subtest: 反思和行动完成以稳定引用与幂等键写入，不允许页面伪造行动状态
ok 151 - 反思和行动完成以稳定引用与幂等键写入，不允许页面伪造行动状态
  ---
  duration_ms: 1.293291
  type: 'test'
  ...
# Subtest: 反思卡留在已完成学习轮次，今日学习只呈现并完成服务端行动事实
ok 152 - 反思卡留在已完成学习轮次，今日学习只呈现并完成服务端行动事实
  ---
  duration_ms: 1.933583
  type: 'test'
  ...
# Subtest: 练习完成反馈只从合法作答计数展示正确率和下一步
ok 153 - 练习完成反馈只从合法作答计数展示正确率和下一步
  ---
  duration_ms: 0.897792
  type: 'test'
  ...
# Subtest: 非法或不完整练习计数失败关闭为中性完成反馈
ok 154 - 非法或不完整练习计数失败关闭为中性完成反馈
  ---
  duration_ms: 0.243333
  type: 'test'
  ...
# Subtest: 课时完成反馈只展示课时事实
ok 155 - 课时完成反馈只展示课时事实
  ---
  duration_ms: 0.126334
  type: 'test'
  ...
# Subtest: 共享学习完成反馈只依赖纯展示 Module，不拥有网络写入能力
ok 156 - 共享学习完成反馈只依赖纯展示 Module，不拥有网络写入能力
  ---
  duration_ms: 0.794375
  type: 'test'
  ...
# Subtest: portrait viewfinder maps the visible center of a landscape camera frame
ok 157 - portrait viewfinder maps the visible center of a landscape camera frame
  ---
  duration_ms: 1.300375
  type: 'test'
  ...
# Subtest: landscape viewfinder accounts for the hidden top and bottom of a portrait camera
ok 158 - landscape viewfinder accounts for the hidden top and bottom of a portrait camera
  ---
  duration_ms: 0.071041
  type: 'test'
  ...
# Subtest: matching aspect ratios preserve the selected normalized rectangle
ok 159 - matching aspect ratios preserve the selected normalized rectangle
  ---
  duration_ms: 1.083417
  type: 'test'
  ...
# Subtest: new entry defaults to four-step learning even with a notebook and preserves explicit historical intent
ok 160 - new entry defaults to four-step learning even with a notebook and preserves explicit historical intent
  ---
  duration_ms: 1.246167
  type: 'test'
  ...
# Subtest: photo errors preserve a changed-question review message and HTTP failure details
ok 161 - photo errors preserve a changed-question review message and HTTP failure details
  ---
  duration_ms: 0.235916
  type: 'test'
  ...
# Subtest: three photo modes choose the next real step
ok 162 - three photo modes choose the next real step
  ---
  duration_ms: 0.094375
  type: 'test'
  ...
# Subtest: letterboxed image rectangles round trip in natural pixels
ok 163 - letterboxed image rectangles round trip in natural pixels
  ---
  duration_ms: 0.634167
  type: 'test'
  ...
# Subtest: authenticated JSON envelope is unwrapped before notebook and batch decoding
ok 164 - authenticated JSON envelope is unwrapped before notebook and batch decoding
  ---
  duration_ms: 0.283084
  type: 'test'
  ...
# Subtest: wrong-question notebook association accepts null and rejects foreign malformed ids
ok 165 - wrong-question notebook association accepts null and rejects foreign malformed ids
  ---
  duration_ms: 0.606625
  type: 'test'
  ...
# Subtest: camera shutdown stops every acquired track
ok 166 - camera shutdown stops every acquired track
  ---
  duration_ms: 0.276
  type: 'test'
  ...
# Subtest: partial collection retry retains the complete reviewed manifest including successful receipts
ok 167 - partial collection retry retains the complete reviewed manifest including successful receipts
  ---
  duration_ms: 1.543333
  type: 'test'
  ...
# Subtest: a new confirmation after editing the same selected card binds its newly reviewed revision
ok 168 - a new confirmation after editing the same selected card binds its newly reviewed revision
  ---
  duration_ms: 0.356375
  type: 'test'
  ...
# Subtest: pending patch blocks leaving; a late save cannot restore a discarded batch
ok 169 - pending patch blocks leaving; a late save cannot restore a discarded batch
  ---
  duration_ms: 8.138791
  type: 'test'
  ...
# Subtest: failed patch retains local edit and retry drains it before leaving
ok 170 - failed patch retains local edit and retry drains it before leaving
  ---
  duration_ms: 4.28925
  type: 'test'
  ...
# Subtest: a committed patch retry reuses the original request identity and expected revision
ok 171 - a committed patch retry reuses the original request identity and expected revision
  ---
  duration_ms: 3.021375
  type: 'test'
  ...
# Subtest: same-batch server refresh keeps queued edits and their retry state
ok 172 - same-batch server refresh keeps queued edits and their retry state
  ---
  duration_ms: 1.11725
  type: 'test'
  ...
# Subtest: enqueued save identities freeze payloads and recover receipt replay after a committed response is lost
ok 173 - enqueued save identities freeze payloads and recover receipt replay after a committed response is lost
  ---
  duration_ms: 0.801334
  type: 'test'
  ...
# Subtest: delayed target snapshot preserves sequential edits, errors and the newest acknowledged state
ok 174 - delayed target snapshot preserves sequential edits, errors and the newest acknowledged state
  ---
  duration_ms: 2.201875
  type: 'test'
  ...
# Subtest: a save receipt older than a reconciled snapshot acknowledges the intent without rolling state back
ok 175 - a save receipt older than a reconciled snapshot acknowledges the intent without rolling state back
  ---
  duration_ms: 0.403542
  type: 'test'
  ...
# Subtest: private original remains non-editable until image decode; failed decode revokes URL and retry succeeds
ok 176 - private original remains non-editable until image decode; failed decode revokes URL and retry succeeds
  ---
  duration_ms: 0.265542
  type: 'test'
  ...
# Subtest: same-component history navigation blocks unsaved A→B and reconciles only clean external changes
ok 177 - same-component history navigation blocks unsaved A→B and reconciles only clean external changes
  ---
  duration_ms: 0.048875
  type: 'test'
  ...
# Subtest: complete source permits checking while collection waits for a complete reference
ok 178 - complete source permits checking while collection waits for a complete reference
  ---
  duration_ms: 0.136125
  type: 'test'
  ...
# Subtest: same revision reference receipt preserves unsaved card and exact retry intent
ok 179 - same revision reference receipt preserves unsaved card and exact retry intent
  ---
  duration_ms: 3.567875
  type: 'test'
  ...
# Subtest: student AI entry mode has one safe build-time parser
ok 180 - student AI entry mode has one safe build-time parser
  ---
  duration_ms: 1.138875
  type: 'test'
  ...
# Subtest: all released learning-coach sources use V1 stable hints and V2 remains a deep-link compatibility page
ok 181 - all released learning-coach sources use V1 stable hints and V2 remains a deep-link compatibility page
  ---
  duration_ms: 1.697
  type: 'test'
  ...
# Subtest: AI coach collapses mobile history into a dismissible drawer
ok 182 - AI coach collapses mobile history into a dismissible drawer
  ---
  duration_ms: 0.588459
  type: 'test'
  ...
# Subtest: AI coach attaches a whole textbook or directly starts one routed knowledge point
ok 183 - AI coach attaches a whole textbook or directly starts one routed knowledge point
  ---
  duration_ms: 0.913625
  type: 'test'
  ...
# Subtest: AI coach only enables LearningRound for a teacher task
ok 184 - AI coach only enables LearningRound for a teacher task
  ---
  duration_ms: 0.431834
  type: 'test'
  ...
# Subtest: wrong-book correction remains on its working review surface when the legacy coach round is disabled
ok 185 - wrong-book correction remains on its working review surface when the legacy coach round is disabled
  ---
  duration_ms: 0.653792
  type: 'test'
  ...
# (node:96754) ExperimentalWarning: The MockTimers API is an experimental feature and might change at any time
# (Use `node --trace-warnings ...` to show where the warning was created)
# Subtest: split CRLF frames complete only on done and preserve answer metadata
ok 186 - split CRLF frames complete only on done and preserve answer metadata
  ---
  duration_ms: 21.687792
  type: 'test'
  ...
# Subtest: EOF without done recovers using the original identity (empty)
ok 187 - EOF without done recovers using the original identity (empty)
  ---
  duration_ms: 0.684042
  type: 'test'
  ...
# Subtest: EOF without done recovers using the original identity (partial)
ok 188 - EOF without done recovers using the original identity (partial)
  ---
  duration_ms: 0.729166
  type: 'test'
  ...
# Subtest: distinct user turns have distinct identities
ok 189 - distinct user turns have distinct identities
  ---
  duration_ms: 0.757666
  type: 'test'
  ...
# Subtest: a supplied journey identity is reused by stream and fallback
ok 190 - a supplied journey identity is reused by stream and fallback
  ---
  duration_ms: 0.3515
  type: 'test'
  ...
# Subtest: ordinary chat without a recovery Adapter rejects incomplete streams without resending
ok 191 - ordinary chat without a recovery Adapter rejects incomplete streams without resending
  ---
  duration_ms: 0.6015
  type: 'test'
  ...
# Subtest: done terminates a still-open connection without waiting for EOF
ok 192 - done terminates a still-open connection without waiting for EOF
  ---
  duration_ms: 0.610417
  type: 'test'
  ...
# Subtest: abort of a pending read cancels the stream and never starts recovery
ok 193 - abort of a pending read cancels the stream and never starts recovery
  ---
  duration_ms: 1.66325
  type: 'test'
  ...
# Subtest: already-aborted turns do not make requests
ok 194 - already-aborted turns do not make requests
  ---
  duration_ms: 0.312291
  type: 'test'
  ...
# Subtest: hard deadline settles even when transport ignores AbortSignal
ok 195 - hard deadline settles even when transport ignores AbortSignal
  ---
  duration_ms: 0.504792
  type: 'test'
  ...
# Subtest: fallback has its own deadline and is attempted only once
ok 196 - fallback has its own deadline and is attempted only once
  ---
  duration_ms: 0.134334
  type: 'test'
  ...
# Subtest: receiving partial text does not extend the hard deadline
ok 197 - receiving partial text does not extend the hard deadline
  ---
  duration_ms: 0.202042
  type: 'test'
  ...
# Subtest: failed recovery preserves the error and does not retry again
ok 198 - failed recovery preserves the error and does not retry again
  ---
  duration_ms: 0.145666
  type: 'test'
  ...
# Subtest: error or invalid protocol invokes recovery: event: error\\ndata: {"message":"失败"}
ok 199 - error or invalid protocol invokes recovery: event: error\\ndata: {"message":"失败"}
  ---
  duration_ms: 0.100625
  type: 'test'
  ...
# Subtest: error or invalid protocol invokes recovery: data: not-json
ok 200 - error or invalid protocol invokes recovery: data: not-json
  ---
  duration_ms: 0.257125
  type: 'test'
  ...
# Subtest: error or invalid protocol invokes recovery: event: done\\ndata: null
ok 201 - error or invalid protocol invokes recovery: event: done\\ndata: null
  ---
  duration_ms: 0.428334
  type: 'test'
  ...
# Subtest: persisted message identity survives done
ok 202 - persisted message identity survives done
  ---
  duration_ms: 0.322125
  type: 'test'
  ...
# Subtest: persisted message identity survives fallback
ok 203 - persisted message identity survives fallback
  ---
  duration_ms: 0.199959
  type: 'test'
  ...
# Subtest: learning projects retain legacy saved links
ok 204 - learning projects retain legacy saved links
  ---
  duration_ms: 0.545917
  type: 'test'
  ...
# Subtest: project switching protects drafts and failed history prevents sending
ok 205 - project switching protects drafts and failed history prevents sending
  ---
  duration_ms: 0.263875
  type: 'test'
  ...
# Subtest: conversation instruction starts with an editable, grade-neutral coach template
ok 206 - conversation instruction starts with an editable, grade-neutral coach template
  ---
  duration_ms: 0.467959
  type: 'test'
  ...
# Subtest: 识别题面默认作答，原图只在需要核对时展开
ok 207 - 识别题面默认作答，原图只在需要核对时展开
  ---
  duration_ms: 8.733959
  type: 'test'
  ...
# Subtest: 多选题沿用已确认的识别题型与选项，不被旧题库降为单选
ok 208 - 多选题沿用已确认的识别题型与选项，不被旧题库降为单选
  ---
  duration_ms: 1.632042
  type: 'test'
  ...
# Subtest: 单选题仅展示单选控件，不展示文本答案框
ok 209 - 单选题仅展示单选控件，不展示文本答案框
  ---
  duration_ms: 0.495542
  type: 'test'
  ...
# Subtest: 填空题才展示文本答案框
ok 210 - 填空题才展示文本答案框
  ---
  duration_ms: 0.313958
  type: 'test'
  ...
# Subtest: 进入待订正题目时不显示答案或解析入口
ok 211 - 进入待订正题目时不显示答案或解析入口
  ---
  duration_ms: 0.703708
  type: 'test'
  ...
# Subtest: 进入已订正题目时不显示答案或解析入口
ok 212 - 进入已订正题目时不显示答案或解析入口
  ---
  duration_ms: 0.199459
  type: 'test'
  ...
# Subtest: 加载、作答、提交中或提交失败均不解锁答案
ok 213 - 加载、作答、提交中或提交失败均不解锁答案
  ---
  duration_ms: 4.104625
  type: 'test'
  ...
# Subtest: 收到正确或错误判定后可查看答案并按需展开解析
ok 214 - 收到正确或错误判定后可查看答案并按需展开解析
  ---
  duration_ms: 1.1105
  type: 'test'
  ...
# [Vue warn]: Property "sourcesOpen" was accessed during render but is not defined on instance. 
#   at <App>
# [Vue warn]: Property "toggleSources" was accessed during render but is not defined on instance. 
#   at <App>
# Subtest: 工具栏只保留一个可搜索错题本下拉，新建在下拉底部
ok 215 - 工具栏只保留一个可搜索错题本下拉，新建在下拉底部
  ---
  duration_ms: 20.000542
  type: 'test'
  ...
# Subtest: 订正详情只呈现作答所需信息，空知识点不占据操作区
ok 216 - 订正详情只呈现作答所需信息，空知识点不占据操作区
  ---
  duration_ms: 0.084791
  type: 'test'
  ...
# Subtest: 题卡使用真实题干与选项，标签在底部，旧题占位标题让位给缩略图
ok 217 - 题卡使用真实题干与选项，标签在底部，旧题占位标题让位给缩略图
  ---
  duration_ms: 3.380333
  type: 'test'
  ...
# Subtest: 模型写出的段内换行和段间空行都保留
ok 218 - 模型写出的段内换行和段间空行都保留
  ---
  duration_ms: 4.037667
  type: 'test'
  ...
# Subtest: 几何证明的中文步骤分别成段并突出步骤标签
ok 219 - 几何证明的中文步骤分别成段并突出步骤标签
  ---
  duration_ms: 0.229041
  type: 'test'
  ...
# Subtest: 已有加粗步骤保留加粗且单独换行
ok 220 - 已有加粗步骤保留加粗且单独换行
  ---
  duration_ms: 0.309291
  type: 'test'
  ...
# Subtest: 列表、代码、多行推导和独立选项保持结构
ok 221 - 列表、代码、多行推导和独立选项保持结构
  ---
  duration_ms: 0.862625
  type: 'test'
  ...
# Subtest: 独立短公式与加框答案仍独立展示，句中公式保持行内
ok 222 - 独立短公式与加框答案仍独立展示，句中公式保持行内
  ---
  duration_ms: 166.677708
  type: 'test'
  ...
# Subtest: 确认上传后，不论题目 ID 是 JSON number 还是数字字符串，都进入指定的错题辅导路由
ok 223 - 确认上传后，不论题目 ID 是 JSON number 还是数字字符串，都进入指定的错题辅导路由
  ---
  duration_ms: 1.982166
  type: 'test'
  ...
# Subtest: 确认响应缺少有效题目 ID 时，不能导航到不确定的辅导页面
ok 224 - 确认响应缺少有效题目 ID 时，不能导航到不确定的辅导页面
  ---
  duration_ms: 0.26975
  type: 'test'
  ...
# Subtest: 错题本把兼容字段收口为订正状态，不允许页面手工标记掌握
ok 225 - 错题本把兼容字段收口为订正状态，不允许页面手工标记掌握
  ---
  duration_ms: 2.788166
  type: 'test'
  ...
# Subtest: 错题页区分空集与损坏的列表响应，并保留可读题面和来源
ok 226 - 错题页区分空集与损坏的列表响应，并保留可读题面和来源
  ---
  duration_ms: 1.255125
  type: 'test'
  ...
# Subtest: 错题列表只接受明确的知识点关联状态，并兼容旧接口为待补充
ok 227 - 错题列表只接受明确的知识点关联状态，并兼容旧接口为待补充
  ---
  duration_ms: 0.129375
  type: 'test'
  ...
# Subtest: 错题详情展示已有知识点，不用空占位挤占作答区
ok 228 - 错题详情展示已有知识点，不用空占位挤占作答区
  ---
  duration_ms: 0.112292
  type: 'test'
  ...
# Subtest: 订正读题不接收错题身份漂移，答对不覆盖后端未订正结果
ok 229 - 订正读题不接收错题身份漂移，答对不覆盖后端未订正结果
  ---
  duration_ms: 5.261291
  type: 'test'
  ...
# Subtest: 多选保留旧接口答案编码、所有已选项及稳定次序，不在前端判分
ok 230 - 多选保留旧接口答案编码、所有已选项及稳定次序，不在前端判分
  ---
  duration_ms: 0.445167
  type: 'test'
  ...
# Subtest: 错题列表只信任 canonical resolved，不让旧掌握位覆盖订正事实
ok 231 - 错题列表只信任 canonical resolved，不让旧掌握位覆盖订正事实
  ---
  duration_ms: 0.101833
  type: 'test'
  ...
# Subtest: 订正响应优先严格 boolean resolved，并仅对旧 0/1 响应兼容
ok 232 - 订正响应优先严格 boolean resolved，并仅对旧 0/1 响应兼容
  ---
  duration_ms: 0.063334
  type: 'test'
  ...
# Subtest: wrong-question: stage drafts survive remount and old replies cannot replace newer history
ok 233 - wrong-question: stage drafts survive remount and old replies cannot replace newer history
  ---
  duration_ms: 3.332125
  type: 'test'
  ...
# Subtest: wrong-question: the same enter/send intent crosses its production protocol Adapter
ok 234 - wrong-question: the same enter/send intent crosses its production protocol Adapter
  ---
  duration_ms: 0.183958
  type: 'test'
  ...
# Subtest: photo-session: stage drafts survive remount and old replies cannot replace newer history
ok 235 - photo-session: stage drafts survive remount and old replies cannot replace newer history
  ---
  duration_ms: 0.105333
  type: 'test'
  ...
# Subtest: photo-session: the same enter/send intent crosses its production protocol Adapter
ok 236 - photo-session: the same enter/send intent crosses its production protocol Adapter
  ---
  duration_ms: 0.127875
  type: 'test'
  ...
# Subtest: failed legacy send retains the original request and submitted card data across reload
ok 237 - failed legacy send retains the original request and submitted card data across reload
  ---
  duration_ms: 0.377958
  type: 'test'
  ...
# Subtest: photo retries retain the original version and intent
ok 238 - photo retries retain the original version and intent
  ---
  duration_ms: 95.649375
  type: 'test'
  ...
# Subtest: multipart persistence restores the same image and cannot write after stop or identity change
ok 239 - multipart persistence restores the same image and cannot write after stop or identity change
  ---
  duration_ms: 5.058834
  type: 'test'
  ...
# Subtest: wrong-question: request cancellation hides late progress and responses, retry retains draft
ok 240 - wrong-question: request cancellation hides late progress and responses, retry retains draft
  ---
  duration_ms: 2.842417
  type: 'test'
  ...
# Subtest: wrong-question: identity change suppresses failure UI and later requests can retry
ok 241 - wrong-question: identity change suppresses failure UI and later requests can retry
  ---
  duration_ms: 2.753208
  type: 'test'
  ...
# Subtest: photo-session: request cancellation hides late progress and responses, retry retains draft
ok 242 - photo-session: request cancellation hides late progress and responses, retry retains draft
  ---
  duration_ms: 6.274958
  type: 'test'
  ...
# Subtest: photo-session: identity change suppresses failure UI and later requests can retry
ok 243 - photo-session: identity change suppresses failure UI and later requests can retry
  ---
  duration_ms: 0.468
  type: 'test'
  ...
# Subtest: uncollected photo session retains its identity when explicitly collected
ok 244 - uncollected photo session retains its identity when explicitly collected
  ---
  duration_ms: 0.302667
  type: 'test'
  ...
# Subtest: 登录失效、不可访问和无效链接有可执行的恢复入口
ok 245 - 登录失效、不可访问和无效链接有可执行的恢复入口
  ---
  duration_ms: 1.1605
  type: 'test'
  ...
# Subtest: 暂时错误可重试，并区分服务错误、连接失败与无效数据
ok 246 - 暂时错误可重试，并区分服务错误、连接失败与无效数据
  ---
  duration_ms: 0.099125
  type: 'test'
  ...
# Subtest: 本目录保留真实本 ID，不把本名或学科当作关联键
ok 247 - 本目录保留真实本 ID，不把本名或学科当作关联键
  ---
  duration_ms: 1.128417
  type: 'test'
  ...
# Subtest: 等待计时按实际时钟累积，结束后保留耗时，新请求重置且卸载停止计时
ok 248 - 等待计时按实际时钟累积，结束后保留耗时，新请求重置且卸载停止计时
  ---
  duration_ms: 2.065208
  type: 'test'
  ...
# (node:96766) ExperimentalWarning: The MockTimers API is an experimental feature and might change at any time
# (Use `node --trace-warnings ...` to show where the warning was created)
# Subtest: done returns the snapshot without waiting for EOF and releases the connection
ok 249 - done returns the snapshot without waiting for EOF and releases the connection
  ---
  duration_ms: 18.656708
  type: 'test'
  ...
# Subtest: UTF-8, CRLF and multi-line data may be split at every byte
ok 250 - UTF-8, CRLF and multi-line data may be split at every byte
  ---
  duration_ms: 1.221
  type: 'test'
  ...
# Subtest: EOF without a complete done frame is a recoverable protocol failure
ok 251 - EOF without a complete done frame is a recoverable protocol failure
  ---
  duration_ms: 0.923041
  type: 'test'
  ...
# Subtest: EOF without a complete done frame is a recoverable protocol failure
ok 252 - EOF without a complete done frame is a recoverable protocol failure
  ---
  duration_ms: 0.2935
  type: 'test'
  ...
# Subtest: HTTP 401 preserves error classification
ok 253 - HTTP 401 preserves error classification
  ---
  duration_ms: 0.888959
  type: 'test'
  ...
# Subtest: HTTP 409 preserves error classification
ok 254 - HTTP 409 preserves error classification
  ---
  duration_ms: 0.881583
  type: 'test'
  ...
# Subtest: HTTP 503 preserves error classification
ok 255 - HTTP 503 preserves error classification
  ---
  duration_ms: 0.572875
  type: 'test'
  ...
# Subtest: SSE error preserves conflict status and releases an open body
ok 256 - SSE error preserves conflict status and releases an open body
  ---
  duration_ms: 0.484791
  type: 'test'
  ...
# Subtest: 105 second deadline covers prepare and closes resources
ok 257 - 105 second deadline covers prepare and closes resources
  ---
  duration_ms: 8.276292
  type: 'test'
  ...
# Subtest: 105 second deadline covers headers and closes resources
ok 258 - 105 second deadline covers headers and closes resources
  ---
  duration_ms: 4.930875
  type: 'test'
  ...
# Subtest: 105 second deadline covers first-content and closes resources
ok 259 - 105 second deadline covers first-content and closes resources
  ---
  duration_ms: 0.479958
  type: 'test'
  ...
# Subtest: 105 second deadline covers after-content and closes resources
ok 260 - 105 second deadline covers after-content and closes resources
  ---
  duration_ms: 1.5205
  type: 'test'
  ...
# Subtest: cancel during a progress callback prevents remaining frames in the same chunk
ok 261 - cancel during a progress callback prevents remaining frames in the same chunk
  ---
  duration_ms: 1.5415
  type: 'test'
  ...
# Subtest: new run cancels old run without old cleanup cancelling the new request
ok 262 - new run cancels old run without old cleanup cancelling the new request
  ---
  duration_ms: 0.618334
  type: 'test'
  ...
# Subtest: identity invalidation stops the request and prevents late callbacks
ok 263 - identity invalidation stops the request and prevents late callbacks
  ---
  duration_ms: 0.208875
  type: 'test'
  ...
# Subtest: request during identity transition never reaches transport
ok 264 - request during identity transition never reaches transport
  ---
  duration_ms: 0.190625
  type: 'test'
  ...
# Subtest: dispose cancels pending work and refuses future sends
ok 265 - dispose cancels pending work and refuses future sends
  ---
  duration_ms: 1.698667
  type: 'test'
  ...
# Subtest: malformed known events fail rather than becoming saved content
ok 266 - malformed known events fail rather than becoming saved content
  ---
  duration_ms: 0.475542
  type: 'test'
  ...
# Subtest: malformed known events fail rather than becoming saved content
ok 267 - malformed known events fail rather than becoming saved content
  ---
  duration_ms: 0.554375
  type: 'test'
  ...
# Subtest: malformed known events fail rather than becoming saved content
ok 268 - malformed known events fail rather than becoming saved content
  ---
  duration_ms: 0.246958
  type: 'test'
  ...
# Subtest: unfinished HTTP error body times out and releases its reader
ok 269 - unfinished HTTP error body times out and releases its reader
  ---
  duration_ms: 0.309416
  type: 'test'
  ...
# Subtest: failed image preparation does not send a model request
ok 270 - failed image preparation does not send a model request
  ---
  duration_ms: 0.17625
  type: 'test'
  ...
# Subtest: telemetry correlates the attempt and separates first text from done, ignoring empty deltas
ok 271 - telemetry correlates the attempt and separates first text from done, ignoring empty deltas
  ---
  duration_ms: 1.291083
  type: 'test'
  ...
# Subtest: telemetry records cancellation once without fabricated first content; observer error cannot break cleanup
ok 272 - telemetry records cancellation once without fabricated first content; observer error cannot break cleanup
  ---
  duration_ms: 1.688583
  type: 'test'
  ...
# Subtest: timeout is separate from retry; each attempt gets a fresh trace without changing the command request ID
ok 273 - timeout is separate from retry; each attempt gets a fresh trace without changing the command request ID
  ---
  duration_ms: 2.740125
  type: 'test'
  ...
# Subtest: 错题上传入口提供选择图片、粘贴图片、拍照和删除已选图片的可见动作
ok 274 - 错题上传入口提供选择图片、粘贴图片、拍照和删除已选图片的可见动作
  ---
  duration_ms: 0.767917
  type: 'test'
  ...
# Subtest: 粘贴与拍照仍复用既有题图格式和大小校验
ok 275 - 粘贴与拍照仍复用既有题图格式和大小校验
  ---
  duration_ms: 0.126041
  type: 'test'
  ...
# Subtest: 保存等待只说明存图，不让学生等待结构化识题
ok 276 - 保存等待只说明存图，不让学生等待结构化识题
  ---
  duration_ms: 0.141333
  type: 'test'
  ...
1..276
# tests 276
# suites 0
# pass 276
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1417.439291
