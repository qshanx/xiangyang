# 原始诊断输出（仅本机工作区路径脱敏）

```text
TAP version 13
# DEBUG request /student/ai-teacher GET
# DEBUG request /assets/index-LxeRjFWa.js GET
# DEBUG request /assets/index-B6xdynef.css GET
# DEBUG request /manifest.webmanifest GET
# DEBUG request /api/auth/me GET
# DEBUG request /icons/xiangyang-192.png GET
# DEBUG request /icons/xiangyang-192.png GET
# DEBUG request /assets/StudentLayout-BATJjrmB.js GET
# DEBUG request /assets/AppMainLayout-BhPPB6hx.js GET
# DEBUG request /assets/InstallShortcutPrompt-CriObM7q.js GET
# DEBUG request /assets/InstallShortcutPrompt-B2bLtnyA.css GET
# DEBUG request /assets/logo-mark-B6E2O1ql.js GET
# DEBUG request /assets/AppMainLayout-DvCcT9k_.css GET
# DEBUG request /assets/MobileBottomNavigation-CFEQT0bD.js GET
# DEBUG request /assets/MobileBottomNavigation-DfrUcnwn.css GET
# DEBUG request /assets/StudentProfileDrawer-DDW8Tlmc.js GET
# DEBUG request /assets/student--UNKhCyr.js GET
# DEBUG request /assets/learner-course-journey-ELhkurEg.js GET
# DEBUG request /assets/student-account-BQh8nXkK.js GET
# DEBUG request /assets/StudentProfileDrawer-CBwRskIU.css GET
# DEBUG request /assets/useNavigationReset-CZ9CLYae.js GET
# DEBUG request /assets/StudentLayout-ClUxq_oF.css GET
# DEBUG request /assets/AiTeacher-BY61DyOp.js GET
# DEBUG request /assets/aiCoachQuestion-CH1n0gnI.js GET
# DEBUG request /assets/richMarkdown-Baiy3JYv.js GET
# DEBUG request /assets/katex-1DpKqLSe.js GET
# DEBUG request /assets/aiCoachQuestion-Dn8Nb2Jz.css GET
# DEBUG request /assets/learning-report-B2Pgt0W2.js GET
# DEBUG request /assets/coachWelcomeTasks-tE2hBVPF.js GET
# DEBUG request /assets/learning-materials-BIwjtBPp.js GET
# DEBUG request /assets/learning-coach-action-4AvIb5ON.js GET
# DEBUG request /assets/learning-assessment-B2-QHMZP.js GET
# DEBUG request /assets/learner-course-journey-CBaMCGf2.js GET
# DEBUG request /assets/AiTeacher-B0_C0iB-.css GET
# DEBUG request /assets/katex-DywYRkvg.css GET
# DEBUG request /api/product-analytics/events POST
# DEBUG request image/svg+xml,%3csvg%20xmlns='http://www.w3.org/2000/svg'%20width='240'%20height='250'%20viewBox='0%200%20240%20250'%20fill='none'%3e%3cdefs%3e%3clinearGradient%20id='leaf'%20x1='70'%20y1='240'%20x2='175'%20y2='20'%20gradientUnits='userSpaceOnUse'%3e%3cstop%20stop-color='%23dce9ce'/%3e%3cstop%20offset='1'%20stop-color='%2388b76d'/%3e%3c/linearGradient%3e%3c/defs%3e%3cellipse%20cx='135'%20cy='236'%20rx='96'%20ry='12'%20fill='%23e2ebd8'/%3e%3cpath%20d='M126%20238C120%20172%20147%20115%20154%2039M131%20199L80%20159M136%20178L190%20135M128%20221L178%20193'%20stroke='%2383a77b'%20stroke-width='2'/%3e%3cpath%20d='M145%20111C118%2070%20133%2038%20171%2012C179%2058%20175%2087%20145%20111Z'%20fill='url(%23leaf)'/%3e%3cpath%20d='M135%20163C99%20150%2086%20122%2092%2089C130%20108%20141%20128%20135%20163Z'%20fill='url(%23leaf)'/%3e%3cpath%20d='M136%20176C143%20139%20173%20119%20211%20119C192%20155%20170%20176%20136%20176Z'%20fill='url(%23leaf)'/%3e%3cpath%20d='M129%20207C93%20210%2067%20189%2056%20157C94%20161%20120%20178%20129%20207Z'%20fill='url(%23leaf)'/%3e%3cpath%20d='M129%20224C144%20195%20168%20186%20199%20192C178%20216%20158%20230%20129%20224Z'%20fill='url(%23leaf)'/%3e%3cpath%20d='M145%20111L168%2021M134%20161L96%2096M138%20174L203%20123M126%20205L62%20161M132%20222L191%20195'%20stroke='%23719663'%20stroke-opacity='.45'/%3e%3c/svg%3e GET
# DEBUG request /assets/logo-mark-UrT8RWMB.png GET
# DEBUG request /api/student/voice-input/availability GET
# DEBUG request /api/student/account GET
# DEBUG request /api/student/available-ai-models GET
# DEBUG request /api/student/learning-projects GET
# DEBUG request /api/student/learning-materials GET
# DEBUG request /api/student/chat-sessions GET
# DEBUG request /api/student/chat-sessions/31/messages GET
# DEBUG request /api/health GET
# DEBUG before radio
# DEBUG after radio
# DEBUG before submit {
#   rect: [ 429, 500.34375, 98, 48.390625 ],
#   disabled: false,
#   hit: '<button data-v-a6cd7e1e="" type="button" class="ai-coach-submit">提交答案</button>'
# }
# DEBUG after submit [
#   '/api/auth/me',
#   '/api/product-analytics/events',
#   '/api/student/voice-input/availability',
#   '/api/student/account',
#   '/api/student/available-ai-models',
#   '/api/student/learning-projects',
#   '/api/student/learning-materials',
#   '/api/student/chat-sessions',
#   '/api/student/chat-sessions/31/messages',
#   '/api/health'
# ]
# DEBUG request /api/product-analytics/events POST
# DEBUG request /api/health GET
# Subtest: 相同题目编号只恢复对应消息的答案，提交与刷新不串题
not ok 1 - 相同题目编号只恢复对应消息的答案，提交与刷新不串题
  ---
  duration_ms: 25001.98625
  type: 'test'
  location: '<workspace>/frontend/test/.photo-placement-ai-click-debug.mjs:148:1'
  failureType: 'testTimeoutFailure'
  error: 'test timed out after 25000ms'
  code: 'ERR_TEST_FAILURE'
  ...
# DEBUG request /api/product-analytics/events POST
# DEBUG request /api/health GET
1..1
# tests 1
# suites 0
# pass 0
# fail 0
# cancelled 1
# skipped 0
# todo 0
# duration_ms 32056.614666
```
